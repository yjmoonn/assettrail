(function attachAssetTrailAccountErasureEngine(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.AssetTrailAccountErasureEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAccountErasureEngine() {
  "use strict";

  // Orchestrate a deliberate, recently authenticated deletion of the initiating
  // account. The callable must independently authenticate and authorize its work.
  async function runAccountErasure({ uid, confirmed, isCurrent, reauthenticate, refreshToken, lock, erase, finish } = {}) {
    if (confirmed !== true) return { status: "cancelled", locked: false };
    if (typeof uid !== "string" || !uid || ![isCurrent, reauthenticate, refreshToken, lock, erase, finish].every((fn) => typeof fn === "function")) {
      return { status: "unavailable", locked: false };
    }
    let locked = false;
    try {
      if (!isCurrent(uid, "initial")) return { status: "account-changed", locked };
      await reauthenticate(uid);
      if (!isCurrent(uid, "initial")) return { status: "account-changed", locked };
      await refreshToken(uid);
      if (!isCurrent(uid, "initial")) return { status: "account-changed", locked };
      // Locking must be synchronous so no queued UI or sync task can run in the
      // gap between the last identity check and local state invalidation.
      lock(uid);
      locked = true;
      if (!isCurrent(uid, "locked")) return { status: "account-changed", locked };
      // expectedUid is a confirmation binding, never the server's authority.
      const response = await erase({ expectedUid: uid });
      if (response?.data?.ok !== true || response.data.status !== "deleted") {
        return { status: "unconfirmed", locked };
      }
    } catch {
      // Network, reauthentication and server failures never imply success.
      // After a request starts, keep the account locked until recovery/retry.
      return { status: locked ? "unconfirmed" : "reauthentication-failed", locked };
    }
    try {
      const outcome = await finish(uid);
      return { status: "deleted", locked, localCleared: outcome?.localCleared === true, signedOut: outcome?.signedOut === true };
    } catch {
      // The server has confirmed deletion but local cleanup may still be needed.
      return { status: "deleted", locked, localCleared: false, signedOut: false };
    }
  }

  return Object.freeze({ runAccountErasure });
});
