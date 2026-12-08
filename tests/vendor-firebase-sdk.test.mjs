// Static/Node ESM smoke check. No production project or network is used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const directory = new URL("../assets/firebase-v12.19.0/", import.meta.url);
const appJs = await readFile(new URL("../app.js", import.meta.url), "utf8");
const apis = {
  app: ["initializeApp", "deleteApp", "getApp"],
  "app-check": ["initializeAppCheck", "ReCaptchaEnterpriseProvider", "getToken"],
  auth: ["getAuth", "GoogleAuthProvider", "signInWithPopup", "signInWithRedirect", "getRedirectResult",
    "signOut", "reauthenticateWithPopup", "setPersistence", "onAuthStateChanged"],
  firestore: ["getFirestore", "doc", "collection", "getDoc", "getDocs", "setDoc", "deleteDoc", "runTransaction"],
  functions: ["getFunctions", "httpsCallable"]
};
const imported = {};
for (const [name, symbols] of Object.entries(apis)) {
  assert.ok(appJs.includes(`import("./assets/firebase-v12.19.0/firebase-${name}.js")`), `Missing local ${name} import`);
  const module = await import(new URL(`firebase-${name}.js`, directory));
  imported[name] = module;
  for (const symbol of symbols) assert.equal(typeof module[symbol], "function", `${name}.${symbol}`);
}
assert.equal(imported.app.SDK_VERSION, "12.19.0");
for (const symbol of ["browserSessionPersistence", "browserLocalPersistence", "inMemoryPersistence"]) {
  assert.ok(imported.auth[symbol], symbol);
}
assert.doesNotMatch(appJs, /import\(["']https?:/);
console.log("Vendored Firebase SDK API and local imports verified.");

await import("./app-appcheck-init.test.mjs");
