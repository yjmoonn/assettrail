import assert from "node:assert/strict";
import security from "../functions/security-controls.js";
import history from "../functions/historical-prices.js";

const {
  deleteAuthenticatedAccount, reserveHistoricalPriceRequest,
  HISTORY_QUOTAS, ERASURE_LEASE_MS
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
  await assert.rejects(reserveHistoricalPriceRequest({ db, auth: auth("alice"), now: NOW }), isError("permission-denied"));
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
  const reserve = (uid, now = NOW) => reserveHistoricalPriceRequest({ db, auth: auth(uid), now });
  const userPath = "users/alice/system/historicalPriceQuota";
  const globalPath = "system/historicalPriceQuota";
  await assert.rejects(reserveHistoricalPriceRequest({ db, auth: null, now: NOW }), isError("unauthenticated"));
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
