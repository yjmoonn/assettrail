import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { derivePublicRules } from "../scripts/prepare_public_rules.mjs";
import security from "../functions/security-controls.js";
import history from "../functions/historical-prices.js";

const {
  deleteAuthenticatedAccount, reserveHistoricalPriceRequest,
  HISTORY_QUOTAS, ERASURE_LEASE_MS, PERSONAL_PROJECT_ID, resolveRuntimeProjectId,
  requireCallableAppCheck
} = security;
const { parseHistoryRequest, loadHistoricalPrices } = history;

const NOW = Date.parse("2026-12-08T06:00:00Z");
const auth = (uid, authTime = Math.floor(NOW / 1000)) => ({ uid, token: { auth_time: authTime } });
const request = (uid, authTime) => ({ auth: auth(uid, authTime), data: { expectedUid: uid } });
const isError = (code) => (error) => error.code === code;

// Only a local, in-memory document store is used by these tests.
function mockFirestore(entries = {}) {
  const docs = new Map(Object.entries(entries));
  const deletedPaths = [];
  let failDeleteOnce = false;
  const db = {
    doc(path) {
      return { path, async set(value) { docs.set(path, value); } };
    },
    async runTransaction(action) {
      const changes = [];
      const result = await action({
        async get(ref) {
          return { exists: docs.has(ref.path), data: () => docs.get(ref.path) };
        },
        set(ref, data) {
          changes.push([ref.path, data]);
        }
      });
      changes.forEach(([path, value]) => docs.set(path, value));
      return result;
    },
    async recursiveDelete(ref) {
      assert.equal(ref.path.split("/").length, 2, "only a single user subtree is erased");
      assert.ok(docs.has("accountErasures/" + ref.path.split("/")[1]), "writes locked before deletion");
      deletedPaths.push(ref.path);
      for (const path of docs.keys()) {
        if (path === ref.path || path.startsWith(ref.path + "/")) docs.delete(path);
      }
      if (failDeleteOnce) {
        failDeleteOnce = false;
        throw new Error("synthetic storage failure");
      }
    }
  };
  return { db, docs, deletedPaths, failNextDelete: () => { failDeleteOnce = true; } };
}

{
  const { db, docs, deletedPaths, failNextDelete } = mockFirestore({
    "users/alice/financeData/primary": { assets: [] },
    "users/alice/financeData/primary/ledgers/ledger/events/event": {},
    "users/alice/financeData/primary/backups/backup": {},
    "users/alice/financeData/primary/histories/history/chunks/chunk": {},
    "users/alice/analysisRuns/legacy": {},
    "users/alice/system/historicalPriceQuota": {},
    "users/bob/financeData/primary": { assets: [] }
  });
  const erasedUsers = [];
  const authService = { async deleteUser(uid) { erasedUsers.push(uid); } };
  const erase = (req, now = NOW) => deleteAuthenticatedAccount({ db, authService, request: req, now, leaseId: "mock-lease" });
  await assert.rejects(erase({ data: { expectedUid: "alice" } }), isError("unauthenticated"));
  await assert.rejects(erase(request("alice", Math.floor(NOW / 1000) - 301)), isError("failed-precondition"));
  await assert.rejects(erase({ auth: auth("alice"), data: {} }), isError("invalid-argument"));
  await assert.rejects(erase({ auth: auth("alice"), data: { expectedUid: "bob" } }), isError("failed-precondition"));
  assert.equal(deletedPaths.length, 0);
  assert.deepEqual(erasedUsers, []);

  docs.set("accountErasures/alice", { state: "deleting", leaseExpiresAtMs: NOW + ERASURE_LEASE_MS });
  await assert.rejects(erase(request("alice")), isError("aborted"));
  docs.delete("accountErasures/alice");

  failNextDelete();
  await assert.rejects(erase(request("alice")), isError("internal"));
  assert.equal(docs.get("accountErasures/alice").state, "deleting");
  assert.equal(docs.get("accountErasures/alice").leaseExpiresAtMs, 0);
  assert.equal(docs.has("users/bob/financeData/primary"), true);
  assert.deepEqual(erasedUsers, []);
  await assert.rejects(reserveHistoricalPriceRequest({ db, auth: auth("alice"), projectId: PERSONAL_PROJECT_ID, now: NOW }), isError("permission-denied"));
  assert.deepEqual(await erase(request("alice")), { ok: true, status: "deleted" });
  assert.deepEqual(deletedPaths, ["users/alice", "users/alice"]);
  assert.deepEqual(erasedUsers, ["alice"]);
  assert.equal([...docs.keys()].filter((path) => path.startsWith("users/alice/")).length, 0);
  assert.equal(docs.get("accountErasures/alice").state, "completed");
  assert.ok(docs.get("accountErasures/alice").expireAt instanceof Date);
  // A repeated confirmation is idempotent and does not touch any other account.
  assert.deepEqual(await erase(request("alice")), { ok: true, status: "deleted" });
  assert.deepEqual(erasedUsers, ["alice"]);
  assert.ok(docs.has("users/bob/financeData/primary"));
}

{
  const { db, docs } = mockFirestore();
  const reserve = (uid, now = NOW) => reserveHistoricalPriceRequest({ db, auth: auth(uid), projectId: PERSONAL_PROJECT_ID, now });
  const userPath = "users/alice/system/historicalPriceQuota";
  const globalPath = "system/historicalPriceQuota";
  await assert.rejects(reserveHistoricalPriceRequest({ db, auth: null, projectId: PERSONAL_PROJECT_ID, now: NOW }), isError("unauthenticated"));
  for (let i = 0; i < HISTORY_QUOTAS.userMinute; i++) await reserve("alice");
  await assert.rejects(reserve("alice"), isError("resource-exhausted"));
  assert.equal(docs.get(userPath).minuteCount, HISTORY_QUOTAS.userMinute);
  await reserve("bob");
  assert.equal(docs.get(globalPath).minuteCount, HISTORY_QUOTAS.userMinute + 1);
  // An exact minute/day transition preserves the separate daily counters.
  await reserve("alice", NOW + 60_000);
  assert.equal(docs.get(userPath).minuteCount, 1);
  assert.equal(docs.get(userPath).dayCount, HISTORY_QUOTAS.userMinute + 1);
  docs.get(userPath).dayCount = HISTORY_QUOTAS.userDay;
  await assert.rejects(reserve("alice", NOW + 60_000), isError("resource-exhausted"));
  docs.get(globalPath).minuteCount = HISTORY_QUOTAS.globalMinute;
  await assert.rejects(reserve("bob", NOW + 60_000), isError("resource-exhausted"));
  await reserve("alice", NOW + 86_400_000);
  assert.equal(docs.get(userPath).dayCount, 1);
}

// Rules generation must retain the exact personal owner/erasure boundary.
{
  const base = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  const external = derivePublicRules(base);
  assert.ok(external.includes("request.auth.uid == userId"));
  assert.ok(external.includes("&& !exists(/databases/$(database)/documents/accountErasures/$(userId))"));
  assert.ok(external.includes("&& publicAccountAllowed(userId)"));
  assert.ok(external.includes("match /users/{userId}/privateAccess/{document=**}"));
  assert.ok(!base.includes("publicAccountAllowed"));
  assert.throws(() => derivePublicRules(external), /Review the external enrollment gate/);
  assert.throws(() => derivePublicRules(base.replace("function signedInAs(userId)", "function changedOwnership(userId)")), /Review the external enrollment gate/);
  // A future changed allow clause requires an explicit integration review.
  assert.throws(() => derivePublicRules(base.replace("allow read, delete: if signedInAs(userId);", "allow read, delete: if newOwnershipPolicy(userId);")), /Review the external enrollment gate/);
}

// The callable integration consumes only the framework's verified app
// context; this unit test uses synthetic context objects, not signed tokens.
{
  const externalProject = "fixture-external-project";
  const demoProject = "demo-assettrail-public-e2e";
  const verifiedContext = {
    appId: "1:123456789:web:fixture",
    token: { app_id: "1:123456789:web:fixture" }
  };
  const demoEnv = {
    FUNCTIONS_EMULATOR: "true",
    FIREBASE_DEBUG_MODE: "true",
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    FIREBASE_EMULATOR_HUB: "127.0.0.1:4400"
  };
  const gate = (projectId, requestApp, env = {}) => requireCallableAppCheck({ projectId, requestApp, env });
  assert.doesNotThrow(() => gate(PERSONAL_PROJECT_ID));
  assert.throws(() => gate(externalProject), isError("failed-precondition"));
  assert.doesNotThrow(() => gate(externalProject, verifiedContext));
  assert.throws(() => gate(externalProject, { appId: verifiedContext.appId }), isError("failed-precondition"));
  assert.throws(() => gate(null, verifiedContext), isError("failed-precondition"));
  assert.doesNotThrow(() => gate(demoProject, null, demoEnv));
  assert.throws(() => gate(externalProject, null, demoEnv), isError("failed-precondition"));
  assert.throws(() => gate(externalProject, verifiedContext, demoEnv), isError("failed-precondition"));
  assert.throws(() => gate(demoProject, null, { ...demoEnv, FIREBASE_EMULATOR_HUB: undefined }), isError("failed-precondition"));
  assert.throws(() => gate(demoProject, null, { ...demoEnv, FIREBASE_AUTH_EMULATOR_HOST: "nonlocal.invalid:9099" }), isError("failed-precondition"));
  assert.throws(() => gate(demoProject, null, { ...demoEnv, FUNCTIONS_EMULATOR: undefined }), isError("failed-precondition"));
  assert.throws(() => gate(externalProject, verifiedContext, { FIREBASE_DEBUG_MODE: "true" }), isError("failed-precondition"));
}

// Only a matching trusted personal runtime ID retains the established
// behavior. These are synthetic project IDs and in-memory Firebase fixtures.
{
  const externalProject = "demo-assettrail-external";
  assert.equal(resolveRuntimeProjectId({ appProjectId: PERSONAL_PROJECT_ID }), PERSONAL_PROJECT_ID);
  assert.equal(resolveRuntimeProjectId({ appProjectId: externalProject, gcloudProject: externalProject }), externalProject);
  assert.equal(resolveRuntimeProjectId({ appProjectId: PERSONAL_PROJECT_ID, googleCloudProject: externalProject }), null);
  assert.equal(resolveRuntimeProjectId(), null);

  const { db, docs } = mockFirestore({
    "users/alice/financeData/primary": { assets: [] },
    "users/bob/financeData/primary": { assets: [] }
  });
  const reserve = (uid, projectId = externalProject) => reserveHistoricalPriceRequest({ db, auth: auth(uid), projectId, now: NOW });
  const policyPath = "system/publicAccessPolicy";
  const memberPath = "users/alice/privateAccess/primary";
  // No configured external policy: even a signed-in user is not enrolled.
  await assert.rejects(reserve("alice"), isError("permission-denied"));
  assert.equal(docs.has("system/historicalPriceQuota"), false);
  docs.set(policyPath, { mode: "UNCONFIGURED" });
  await assert.rejects(reserve("alice"), isError("permission-denied"));
  docs.set(policyPath, { mode: "PILOT" });
  docs.set(memberPath, { enabled: true });
  await reserve("alice");
  assert.equal(docs.get("users/alice/system/historicalPriceQuota").minuteCount, 1);
  await assert.rejects(reserve("bob"), isError("permission-denied"));
  docs.set(memberPath, { enabled: false });
  await assert.rejects(reserve("alice"), isError("permission-denied"));
  // Opting into OPEN explicitly changes the policy for authenticated owners.
  docs.set(policyPath, { mode: "OPEN" });
  await reserve("bob");
  assert.equal(docs.get("users/bob/system/historicalPriceQuota").minuteCount, 1);
  await assert.rejects(reserve("bob", null), isError("permission-denied"));
  docs.set("accountErasures/bob", { state: "deleting" });
  await assert.rejects(reserve("bob"), isError("permission-denied"));
  // An owner whose invitation was revoked must still be able to erase their
  // own subtree (including admission membership); other accounts stay intact.
  docs.set(policyPath, { mode: "PILOT" });
  const deletedAuth = [];
  const result = await deleteAuthenticatedAccount({
    db, authService: { async deleteUser(uid) { deletedAuth.push(uid); } },
    request: request("alice"), now: NOW, leaseId: "mock-external-lease"
  });
  assert.deepEqual(result, { ok: true, status: "deleted" });
  assert.deepEqual(deletedAuth, ["alice"]);
  assert.equal(docs.has(memberPath), false);
  assert.equal(docs.has("users/alice/financeData/primary"), false);
  assert.equal(docs.has("users/bob/financeData/primary"), true);
  assert.equal(docs.has(policyPath), true);
}

{
  const args = { startDate: "2026-12-01", endDate: "2026-12-07", instruments: ["KRX:005930"] };
  const parsed = parseHistoryRequest(args, NOW);
  assert.ok(parsed);
  assert.equal(parseHistoryRequest({ ...args, startDate: "2010-01-01", endDate: "2010-12-01" }, NOW), null);
  assert.equal(parseHistoryRequest({ ...args, instruments: Array(9).fill("KRX:005930") }, NOW), null);
  const result = await loadHistoricalPrices(parsed, async (url, options) => {
    assert.equal(options.redirect, "error");
    const body = new URL(url).hostname === "m.stock.naver.com"
      ? [{ localTradedAt: "2026-12-04", closePrice: "10000" }]
      : [{ localDate: "20261204" }];
    return new Response(JSON.stringify(body));
  });
  assert.equal(result.prices["KRX:005930"]["2026-12-04"], 10000);
  // A synthetic oversized provider response is discarded before its JSON is used.
  const oversized = await loadHistoricalPrices(parsed, async () => new Response(" ".repeat(1024 * 1024 + 1)));
  assert.deepEqual(oversized.prices, {});
  assert.deepEqual(oversized.sessions, {});
}

console.log("Backend security controls tests passed (mock data only).");
