import assert from "node:assert/strict";
import engine from "../account-erasure-engine.js";

function scenario(overrides = {}) {
  const calls = [];
  const options = {
    uid: "synthetic-user",
    confirmed: true,
    isCurrent: () => true,
    reauthenticate: async () => { calls.push("reauthenticate"); },
    refreshToken: async () => { calls.push("refreshToken"); },
    lock: () => { calls.push("lock"); },
    erase: async (input) => {
      calls.push("erase");
      assert.deepEqual(input, { expectedUid: "synthetic-user" });
      return { data: { ok: true, status: "deleted" } };
    },
    finish: async () => { calls.push("finish"); return { localCleared: true, signedOut: true }; },
    ...overrides
  };
  return { calls, options };
}

const success = scenario();
assert.deepEqual(await engine.runAccountErasure(success.options), {
  status: "deleted", locked: true, localCleared: true, signedOut: true
});
assert.deepEqual(success.calls, ["reauthenticate", "refreshToken", "lock", "erase", "finish"]);

const cancelled = scenario({ confirmed: false });
assert.equal((await engine.runAccountErasure(cancelled.options)).status, "cancelled");
assert.deepEqual(cancelled.calls, []);

const stale = scenario({ isCurrent: () => false });
assert.equal((await engine.runAccountErasure(stale.options)).status, "account-changed");
assert.deepEqual(stale.calls, []);

const reauthCancelled = scenario({ reauthenticate: async () => { throw new Error("cancelled"); } });
assert.deepEqual(await engine.runAccountErasure(reauthCancelled.options), { status: "reauthentication-failed", locked: false });
assert.deepEqual(reauthCancelled.calls, []);

const unconfirmed = scenario({ erase: async () => ({ data: { ok: false } }) });
assert.deepEqual(await engine.runAccountErasure(unconfirmed.options), { status: "unconfirmed", locked: true });
assert.deepEqual(unconfirmed.calls, ["reauthenticate", "refreshToken", "lock"]);

const transportError = scenario({ erase: async () => { throw new Error("connection interrupted"); } });
assert.deepEqual(await engine.runAccountErasure(transportError.options), { status: "unconfirmed", locked: true });
assert.deepEqual(transportError.calls, ["reauthenticate", "refreshToken", "lock"]);

const cleanupFailed = scenario({ finish: async () => { throw new Error("local storage unavailable"); } });
assert.deepEqual(await engine.runAccountErasure(cleanupFailed.options), {
  status: "deleted", locked: true, localCleared: false, signedOut: false
});
assert.deepEqual(cleanupFailed.calls, ["reauthenticate", "refreshToken", "lock", "erase"]);
console.log("Account erasure consent, reauthentication, identity binding and completion status tests passed.");
