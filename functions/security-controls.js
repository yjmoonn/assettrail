const { randomUUID } = require("node:crypto");

const RECENT_AUTH_SECONDS = 5 * 60;
// The lease exceeds the callable's 540-second timeout, including a small buffer.
const ERASURE_LEASE_MS = 10 * 60 * 1000;
const ERASURE_TOMBSTONE_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const HISTORY_QUOTAS = Object.freeze({
  userMinute: 12,
  userDay: 120,
  globalMinute: 60,
  globalDay: 2_000
});

class SecurityControlError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function authenticatedUid(auth) {
  const uid = auth?.uid;
  if (typeof uid !== "string" || !uid || uid.length > 128 || uid.includes("/")
      || uid === "." || uid === "..") {
    throw new SecurityControlError("unauthenticated", "로그인이 필요합니다.");
  }
  return uid;
}

function requireRecentAuth(auth, now) {
  const uid = authenticatedUid(auth);
  const authTime = auth.token?.auth_time;
  const ageSeconds = Math.floor(now / 1000) - authTime;
  if (!Number.isSafeInteger(authTime) || ageSeconds < 0 || ageSeconds > RECENT_AUTH_SECONDS) {
    throw new SecurityControlError("failed-precondition", "계정 삭제를 진행하려면 다시 로그인 인증을 해 주세요.");
  }
  return uid;
}

function erasureRef(db, uid) {
  return db.doc(`accountErasures/${uid}`);
}

function currentCount(data, windowName, countName, window) {
  const count = data?.[countName];
  if (data?.[windowName] !== window) return 0;
  // Invalid server-only counters must fail closed rather than reset a limit.
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new SecurityControlError("internal", "가격 조회를 잠시 후 다시 시도해 주세요.");
  }
  return count;
}

function nextCounts(data, now, minuteLimit, dayLimit) {
  const minute = Math.floor(now / MINUTE_MS);
  const day = Math.floor(now / DAY_MS);
  const minuteCount = currentCount(data, "minute", "minuteCount", minute);
  const dayCount = currentCount(data, "day", "dayCount", day);
  if (minuteCount >= minuteLimit || dayCount >= dayLimit) {
    throw new SecurityControlError("resource-exhausted", "가격 조회 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.");
  }
  return { minute, day, minuteCount: minuteCount + 1, dayCount: dayCount + 1 };
}

// A reservation is charged before any upstream request, including partial failures.
// A per-user counter lives in the owner's erased subtree; the global counter stores no UID.
async function reserveHistoricalPriceRequest({ db, auth, now = Date.now() }) {
  const uid = authenticatedUid(auth);
  const marker = erasureRef(db, uid);
  const user = db.doc(`users/${uid}/system/historicalPriceQuota`);
  const global = db.doc("system/historicalPriceQuota");
  return db.runTransaction(async (transaction) => {
    const markerSnapshot = await transaction.get(marker);
    if (markerSnapshot.exists) {
      throw new SecurityControlError("permission-denied", "삭제 중이거나 삭제된 계정의 가격 조회를 사용할 수 없습니다.");
    }
    const userSnapshot = await transaction.get(user);
    const globalSnapshot = await transaction.get(global);
    const userCounts = nextCounts(userSnapshot.data(), now, HISTORY_QUOTAS.userMinute, HISTORY_QUOTAS.userDay);
    const globalCounts = nextCounts(globalSnapshot.data(), now, HISTORY_QUOTAS.globalMinute, HISTORY_QUOTAS.globalDay);
    transaction.set(user, userCounts);
    transaction.set(global, globalCounts);
  });
}

async function deleteAuthenticatedAccount({ db, authService, request, now = Date.now(), leaseId = randomUUID() }) {
  const uid = requireRecentAuth(request.auth, now);
  // The confirmation UID is only a consistency assertion for consent. The
  // deletion target is derived exclusively from the server-verified Auth UID.
  if (!request.data || typeof request.data !== "object" || Array.isArray(request.data)
      || Object.keys(request.data).length !== 1 || typeof request.data.expectedUid !== "string") {
    throw new SecurityControlError("invalid-argument", "계정 삭제 확인 정보가 필요합니다.");
  }
  if (request.data.expectedUid !== uid) {
    throw new SecurityControlError("failed-precondition", "계정이 변경되었습니다. 삭제할 계정을 다시 확인해 주세요.");
  }

  const marker = erasureRef(db, uid);
  const reserved = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(marker);
    const previous = snapshot.data() || {};
    if (previous.state === "completed") return false;
    if (previous.leaseExpiresAtMs > now) {
      throw new SecurityControlError("aborted", "계정 삭제가 진행 중입니다. 잠시 후 다시 시도해 주세요.");
    }
    transaction.set(marker, {
      state: "deleting",
      leaseId,
      leaseExpiresAtMs: now + ERASURE_LEASE_MS
    });
    return true;
  });
  if (!reserved) return { ok: true, status: "deleted" };

  try {
    // The marker denies all client access to this UID before recursive deletion.
    // This intentionally includes inactive generations, migration/conflict backups
    // and legacy analysis collections, not only the currently active documents.
    await db.recursiveDelete(db.doc(`users/${uid}`));
    // Record that the subtree is gone before the Auth identity is removed.
    // If this write fails the account still exists and the operation is retryable.
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(marker);
      if (snapshot.data()?.leaseId !== leaseId) {
        throw new SecurityControlError("aborted", "계정 삭제가 다른 작업에서 진행 중입니다.");
      }
      transaction.set(marker, {
        state: "deleting",
        phase: "data-deleted",
        leaseId,
        leaseExpiresAtMs: now + ERASURE_LEASE_MS
      });
    });
    try {
      await authService.deleteUser(uid);
    } catch (error) {
      if (error?.code !== "auth/user-not-found") throw error;
    }
    // Keep an admin-only tombstone longer than any existing Firebase ID token.
    // Operators must configure Firestore TTL on accountErasures.expireAt.
    try {
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(marker);
        if (snapshot.data()?.state === "completed") return;
        if (snapshot.data()?.leaseId !== leaseId) throw new Error("Erasure lease changed");
        transaction.set(marker, {
          state: "completed",
          expireAt: new Date(Date.now() + ERASURE_TOMBSTONE_MS)
        });
      });
    } catch {
      // Data and Auth have both been erased. Never misreport failure after that
      // point; preserve the locked data-deleted marker for operator cleanup.
      console.warn("Account erasure completed; marker finalization requires reconciliation.");
    }
    return { ok: true, status: "deleted" };
  } catch {
    // The marker MUST remain, including after partial deletion. Release only our
    // lease so the authenticated user may resume, and never return raw errors.
    try {
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(marker);
        if (snapshot.data()?.leaseId === leaseId) {
          transaction.set(marker, { state: "deleting", leaseExpiresAtMs: 0 });
        }
      });
    } catch {
      // If even lease release fails, it expires automatically.
    }
    throw new SecurityControlError("internal", "계정 삭제를 완료하지 못했습니다. 다시 인증한 후 재시도해 주세요.");
  }
}

module.exports = {
  SecurityControlError, authenticatedUid, requireRecentAuth,
  reserveHistoricalPriceRequest, deleteAuthenticatedAccount, HISTORY_QUOTAS,
  ERASURE_LEASE_MS, ERASURE_TOMBSTONE_MS
};
