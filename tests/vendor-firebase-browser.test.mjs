// Chromium checks actual shipped ESM modules with a synthetic config, no auth
// login or Firestore/Functions request. Any external request is blocked.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
const sdkRoot = "/assets/firebase-v12.19.0/";
const files = new Set(["firebase-app.js", "firebase-app-check.js", "firebase-auth.js", "firebase-firestore.js", "firebase-functions.js"]);
const script = `
import * as appSdk from '${sdkRoot}firebase-app.js';
try {
  const app = appSdk.initializeApp({ apiKey: 'fake-emulator-only', projectId: 'demo-assettrail-sdk', appId: 'fake-emulator-app', authDomain: 'localhost' });
  // Match runtime initialization order, but never initialize the real
  // reCAPTCHA provider or call protected backend services in this test.
  const checkSdk = await import('${sdkRoot}firebase-app-check.js');
  const authSdk = await import('${sdkRoot}firebase-auth.js');
  const fireSdk = await import('${sdkRoot}firebase-firestore.js');
  const funcSdk = await import('${sdkRoot}firebase-functions.js');
  const auth = authSdk.getAuth(app);
  await authSdk.setPersistence(auth, authSdk.inMemoryPersistence);
  const db = fireSdk.getFirestore(app);
  const functions = funcSdk.getFunctions(app);
  const provider = new authSdk.GoogleAuthProvider();
  const observed = await new Promise((resolve, reject) => {
    let unlisten = () => {};
    const timer = setTimeout(() => { unlisten(); reject(new Error('Auth initialization timed out')); }, 10000);
    unlisten = authSdk.onAuthStateChanged(auth, (user) => { clearTimeout(timer); unlisten(); resolve(user); });
  });
  window.result = {
    sdk: appSdk.SDK_VERSION,
    authEmpty: observed === null,
    provider: provider.providerId,
    appCheckApi: typeof checkSdk.initializeAppCheck === 'function' && typeof checkSdk.ReCaptchaEnterpriseProvider === 'function' && typeof checkSdk.getToken === 'function',
    sameApp: auth.app === app && db.app === app && functions.app === app,
    callable: typeof funcSdk.httpsCallable(functions, 'testOnly'),
    document: fireSdk.doc(db, 'synthetic', 'only').path
  };
  await appSdk.deleteApp(app);
} catch (error) {
  window.result = { error: String(error) };
}
`;
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const name = url.pathname.startsWith(sdkRoot) ? url.pathname.slice(sdkRoot.length) : "";
  if (url.pathname === "/") {
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self'; base-uri 'none'");
    res.setHeader("Content-Type", "text/html");
    return res.end("<!doctype html><html><head><meta charset=utf-8><title>Offline SDK smoke</title></head><body><script type=module src=/smoke.js></script></body></html>");
  }
  if (url.pathname === "/smoke.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(script);
  }
  if (files.has(name)) {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(await readFile(new URL(`../assets/firebase-v12.19.0/${name}`, import.meta.url)));
  }
  res.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
const external = [];
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", headless: true });
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(new URL(route.request().url()).origin);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(() => window.result, null, { timeout: 15000 });
  assert.deepEqual(await page.evaluate(() => window.result), {
    sdk: "12.19.0", authEmpty: true, provider: "google.com", appCheckApi: true, sameApp: true,
    callable: "function", document: "synthetic/only"
  });
  assert.deepEqual(external, [], "unexpected non-local request");
  assert.deepEqual(errors, []);
  console.log("Chromium self-hosted SDK smoke passed with no external requests.");
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
