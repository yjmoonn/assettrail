// Exercise the actual app.js initialization function with only in-memory
// Firebase stubs. Never uses a real site key, token, OAuth or external host.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const source = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const start = source.indexOf("async function initFirebase() {");
const end = source.indexOf("async function applyLoginPersistence() {", start);
assert.ok(start >= 0 && end > start);
const functionSource = source.slice(start, end);
const syntheticKey = "6L" + "A".repeat(38);
async function exercise({ publicRelease = false, key, failAt = null, hasConfig = true } = {}) {
  const calls = [];
  const notices = [];
  const logs = [];
  const app = {};
  const cloud = { enabled: false, ready: false };
  const appCheck = {};
  class ReCaptchaEnterpriseProvider {
    constructor(siteKey) {
      assert.equal(siteKey, syntheticKey);
      calls.push("provider");
    }
  }
  const modules = {
    app: {
      initializeApp() { calls.push("initializeApp"); return app; },
      async deleteApp(instance) { assert.equal(instance, app); calls.push("deleteApp"); }
    },
    appCheck: {
      ReCaptchaEnterpriseProvider,
      initializeAppCheck(instance, options) {
        assert.equal(instance, app);
        assert.equal(options.isTokenAutoRefreshEnabled, true);
        assert.ok(options.provider instanceof ReCaptchaEnterpriseProvider);
        calls.push("initializeAppCheck");
        if (failAt === "init") throw Error("synthetic-sensitive-error");
        return appCheck;
      },
      async getToken(instance) {
        assert.equal(instance, appCheck);
        calls.push("getToken");
        if (failAt === "token") throw Error("synthetic-sensitive-error");
        if (failAt === "empty") return {};
        if (failAt === "timeout") return new Promise(() => {});
        return { token: "synthetic-token" };
      }
    },
    auth: {
      getAuth(instance) { assert.equal(instance, app); calls.push("getAuth"); return {}; },
      GoogleAuthProvider: class {},
      getRedirectResult: async () => null,
      onAuthStateChanged() { calls.push("onAuthStateChanged"); }
    },
    firestore: {
      getFirestore(instance) { assert.equal(instance, app); calls.push("getFirestore"); return {}; }
    },
    functions: {
      getFunctions(instance) { assert.equal(instance, app); calls.push("getFunctions"); return {}; },
      httpsCallable: () => () => {}
    }
  };
  const window = { assetTrailFirebaseModules: modules, assetTrailPublicRelease: publicRelease };
  if (key !== undefined) window.assetTrailAppCheckSiteKey = key;
  const context = {
    window, cloud, firebaseConfig: {}, els: {},
    hasFirebaseConfig: () => hasConfig,
    setSyncStatus: (text) => notices.push(text),
    trustedDeviceEnabled: () => false,
    applyLoginPersistence: async () => { if (failAt === "persistence") throw Error("synthetic-sensitive-error"); },
    console: { error: (...values) => logs.push(values.join(" ")), warn: () => {} },
    setTimeout: failAt === "timeout" ? (callback) => setTimeout(callback, 0) : setTimeout,
    clearTimeout
  };
  await runInNewContext(functionSource + "\ninitFirebase();", context);
  return { calls, notices, logs, cloud };
}

const personal = await exercise();
assert.equal(personal.cloud.ready, true);
assert.deepEqual(personal.calls, ["initializeApp", "getAuth", "getFirestore", "getFunctions", "onAuthStateChanged"]);
for (const key of [undefined, null, "", "short", "<invalid-provider>"]) {
  const blocked = await exercise({ publicRelease: true, key });
  assert.deepEqual(blocked.calls, [], "missing/invalid public key must stop before Firebase app initialization");
  assert.equal(blocked.cloud.enabled, false);
  assert.equal(blocked.cloud.ready, false);
  assert.ok(blocked.notices.includes("클라우드 보안 확인 실패"));
}
const noConfig = await exercise({ publicRelease: true, key: syntheticKey, hasConfig: false });
assert.deepEqual(noConfig.calls, []);
assert.equal(noConfig.cloud.ready, false);
assert.ok(noConfig.notices.includes("클라우드 보안 설정 확인 실패"));

for (const publicRelease of [true, false]) {
  const success = await exercise({ publicRelease, key: syntheticKey });
  assert.deepEqual(success.calls, ["initializeApp", "provider", "initializeAppCheck", "getToken", "getAuth", "getFirestore", "getFunctions", "onAuthStateChanged"]);
  assert.equal(success.cloud.ready, true);
  assert.equal(success.cloud.enabled, true);
}
for (const failure of ["init", "token", "empty", "timeout"]) {
  const blocked = await exercise({ publicRelease: true, key: syntheticKey, failAt: failure });
  assert.equal(blocked.cloud.ready, false);
  assert.equal(blocked.cloud.enabled, false);
  assert.ok(blocked.calls.includes("deleteApp"));
  assert.ok(!blocked.calls.some((call) => ["getAuth", "getFirestore", "getFunctions", "onAuthStateChanged"].includes(call)));
  assert.ok(blocked.notices.includes("클라우드 보안 확인 실패"));
  assert.ok(!blocked.logs.some((log) => log.includes("synthetic-sensitive-error")));
}
// Even if App Check obtained a token, any later protected initialization
// failure must not leave the cloud status enabled.
const partial = await exercise({ publicRelease: true, key: syntheticKey, failAt: "persistence" });
assert.equal(partial.cloud.ready, false);
assert.equal(partial.cloud.enabled, false);
assert.ok(partial.calls.includes("deleteApp"));
assert.ok(!partial.calls.includes("onAuthStateChanged"));
assert.ok(!partial.logs.some((log) => log.includes("synthetic-sensitive-error")));
console.log("App Check initialization fail-closed tests passed (mock modules only).");
