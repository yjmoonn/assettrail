const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const { parseHistoryRequest, loadHistoricalPrices } = require("./historical-prices");
const { SecurityControlError, authenticatedUid, reserveHistoricalPriceRequest, deleteAuthenticatedAccount } = require("./security-controls");

initializeApp();

function publicSecurityError(error, message) {
  if (error instanceof SecurityControlError) return new HttpsError(error.code, error.message);
  return new HttpsError("internal", message);
}

exports.getHistoricalPrices = onCall({ maxInstances: 4, concurrency: 4, timeoutSeconds: 35 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const range = parseHistoryRequest(request.data);
  if (!range) throw new HttpsError("invalid-argument", "종목 또는 가격 조회 기간이 올바르지 않습니다.");
  try {
    await reserveHistoricalPriceRequest({ db: getFirestore(), auth: request.auth });
    return await loadHistoricalPrices(range);
  } catch (error) {
    throw publicSecurityError(error, "가격 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }
});

// App Check must be configured in the browser and monitored before enforcement.
// These callable functions still require server-verified Firebase Auth, quotas
// and (for erasure) recent reauthentication.
exports.deleteMyAccount = onCall(
  { maxInstances: 2, concurrency: 1, timeoutSeconds: 540 },
  async (request) => {
    try {
      return await deleteAuthenticatedAccount({ db: getFirestore(), authService: getAuth(), request });
    } catch (error) {
      throw publicSecurityError(error, "계정 삭제를 마치지 못했습니다. 다시 인증한 후 재시도해 주세요.");
    }
  }
);

const githubToken = defineSecret("ASSETTRAIL_GITHUB_TOKEN");
const allowedUid = defineString("ASSETTRAIL_PRICE_REFRESH_UID");
const requestRef = getFirestore().doc("system/priceRefresh");
const COOLDOWN_MS = 10 * 60 * 1000;

exports.requestPriceRefresh = onCall(
  { secrets: [githubToken], maxInstances: 1, timeoutSeconds: 30 },
  async (request) => {
    let uid;
    try {
      uid = authenticatedUid(request.auth);
    } catch (error) {
      throw publicSecurityError(error, "로그인이 필요합니다.");
    }
    if (!allowedUid.value() || uid !== allowedUid.value()) {
      throw new HttpsError("permission-denied", "가격 최신화 권한이 없습니다.");
    }

    const now = Date.now();
    const reservation = await getFirestore().runTransaction(async (transaction) => {
      const marker = await transaction.get(getFirestore().doc(`accountErasures/${uid}`));
      if (marker.exists) throw new HttpsError("permission-denied", "삭제 중인 계정의 가격 최신화 권한이 없습니다.");
      const snapshot = await transaction.get(requestRef);
      const previous = snapshot.exists ? snapshot.data() : {};
      const previousAt = Number(previous.requestedAtMs || 0);
      if (now - previousAt < COOLDOWN_MS) {
        return { accepted: false, runUrl: previous.runUrl || null };
      }
      transaction.set(requestRef, {
        requestedAtMs: now,
        requestedAt: FieldValue.serverTimestamp(),
        runId: null,
        runUrl: null
      });
      return { accepted: true };
    });
    if (!reservation.accepted) return reservation;

    try {
      const response = await fetch(
        "https://api.github.com/repos/yjmoonn/assettrail/actions/workflows/deploy-pages.yml/dispatches",
        {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${githubToken.value()}`,
            "X-GitHub-Api-Version": "2026-03-10",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ ref: "main", inputs: { generate_prices: "true" } })
        }
      );
      if (!response.ok) throw new HttpsError("internal", `GitHub Actions 실행 실패: ${response.status}`);
      const body = await response.json().catch(() => ({}));
      await requestRef.set({
        requestedAtMs: now,
        requestedAt: FieldValue.serverTimestamp(),
        runId: body.workflow_run_id || null,
        runUrl: body.html_url || "https://github.com/yjmoonn/assettrail/actions"
      });
      return { accepted: true, runUrl: body.html_url || null };
    } catch (error) {
      await requestRef.set({
        requestedAtMs: now,
        requestedAt: FieldValue.serverTimestamp(),
        runId: null,
        runUrl: null,
        error: "DISPATCH_FAILED"
      });
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("internal", "가격 최신화 요청에 실패했습니다.");
    }
  }
);
