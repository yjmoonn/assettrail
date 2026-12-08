// Offline smoke test for the actual meta CSP and pinned font. All external
// requests are either synthetic Firebase SDK modules or blocked; no real
// authentication session, API, data source or production page is contacted.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};
const fontPath = "assets/pretendard-v1.3.9/PretendardVariable.woff2";
const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, "http://127.0.0.1");
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (file !== fontPath && !/^[a-z][a-z0-9-]*\.(?:html|js|css|svg)$/.test(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.setHeader("Content-Type", mime[extname(file)]);
    response.end(await readFile(join(process.cwd(), file)));
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const sdkOrigin = "https://www.gstatic.com/firebasejs/10.12.5/";
const sdkModules = {
  "firebase-app.js": "export const initializeApp = () => ({});",
  "firebase-auth.js": `
    export const getAuth = () => ({});
    export class GoogleAuthProvider {}
    export const browserSessionPersistence = { name: "session" };
    export const browserLocalPersistence = { name: "local" };
    export const inMemoryPersistence = { name: "memory" };
    export const setPersistence = async () => {};
    export const onAuthStateChanged = (_auth, callback) => queueMicrotask(() => callback(null));
    export const getRedirectResult = async () => null;
    export const signInWithPopup = async () => ({ user: { uid: "fixture", email: "fixture@example.invalid" } });
    export const signOut = async () => {};
  `,
  "firebase-firestore.js": `
    export const getFirestore = () => ({});
    export const doc = (_db, ...parts) => ({ path: parts.join("/") });
    export const getDoc = async () => ({ exists: () => false });
    export const setDoc = async () => { throw new Error("Unexpected fixture cloud write"); };
  `,
  "firebase-functions.js": "export const mock = true;"
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const sdkSeen = new Set();
const unexpectedExternal = [];
const pageErrors = [];
const cspViolations = [];
const fontResponses = [];
try {
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.href.startsWith(sdkOrigin) && Object.hasOwn(sdkModules, url.pathname.split("/").at(-1))) {
      const name = url.pathname.split("/").at(-1);
      assert.equal(route.request().headers().referer, undefined);
      sdkSeen.add(name);
      return route.fulfill({
        body: sdkModules[name],
        contentType: "text/javascript",
        headers: { "Access-Control-Allow-Origin": "*" }
      });
    }
    if (url.origin !== origin) {
      unexpectedExternal.push(url.origin);
      return route.abort();
    }
    if (url.pathname === "/firebase-config.js") {
      return route.fulfill({
        contentType: "text/javascript",
        body: 'window.firebaseConfig = { apiKey: "test-only", projectId: "demo-offline", authDomain: "fixture.invalid", appId: "test-only" };'
      });
    }
    if (url.pathname === "/prices.json") {
      return route.fulfill({ json: {
        generatedAt: "2026-12-08T00:00:00Z",
        prices: { KRX: {}, US: {} },
        fx: { USDKRW: { rate: 1300, date: "2026-12-07", sessionStatus: "FINAL_CLOSE" } },
        errors: []
      } });
    }
    if (url.pathname === "/symbols.json") {
      return route.fulfill({ json: { generatedAt: "2026-12-08T00:00:00Z", symbols: { KRX: {}, US: {} } } });
    }
    return route.continue();
  });
  await context.addInitScript(() => {
    window.__cspViolations = [];
    window.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations.push(event.effectiveDirective);
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".woff2")) fontResponses.push(response.status());
  });

  await page.goto(origin);
  await page.waitForFunction(() => document.querySelector("#loginBtn") && !document.querySelector("#loginBtn").hidden);
  await page.waitForFunction(() => document.querySelector("#syncStatus")?.textContent === "로그인 필요");
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual([...sdkSeen].sort(), Object.keys(sdkModules).sort(), "all dynamic Firebase SDK module imports satisfy the CSP");
  assert.ok(await page.evaluate(() => [...document.fonts].some((face) => face.status === "loaded" && face.family.includes("Pretendard Variable"))));
  assert.ok(fontResponses.includes(200), "pinned local font is available");
  for (const width of [1440, 1280, 390, 430]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator("#settingsBtn").click();
    assert.equal(await page.locator("#loginBtn").isVisible(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  cspViolations.push(...await page.evaluate(() => window.__cspViolations));

  await page.goto(`${origin}/privacy.html`);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator("h1").innerText(), "개인정보 안내");
  assert.equal(await page.locator("script").count(), 0);
  for (const width of [1440, 1280, 390, 430]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `privacy: no horizontal overflow at ${width}px`);
    assert.equal(await page.getByRole("link", { name: /AssetTrail로 돌아가기/ }).isVisible(), true);
  }
  cspViolations.push(...await page.evaluate(() => window.__cspViolations));
  assert.deepEqual(cspViolations, [], "no CSP violations in legitimate offline UI flows");
  assert.deepEqual(unexpectedExternal, []);
  assert.deepEqual(pageErrors, []);
  console.log("Offline frontend CSP/font/privacy browser checks passed.");
} finally {
  await context.close();
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
