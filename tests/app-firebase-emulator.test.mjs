// Normal functional integration against isolated Firebase emulators, using the
// real app, local browser SDK modules, real SDK persistence/transactions and
// the actual callable functions. Email/password is a synthetic emulator-only
// stand-in for Google provider popup interactions; real OAuth is not exercised.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { STATIC_SITE_FILES } from "../scripts/prepare_static_site.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const project = process.env.ASSETTRAIL_EMULATOR_PROJECT;
assert.match(project || "", /^demo-assettrail-public-e2e$/);
const siteDir = process.env.ASSETTRAIL_EMULATOR_SITE_DIR;
assert.ok(siteDir && siteDir.endsWith("/staging-site/public"), "disposable staging artifact required");
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const functionsHost = process.env.ASSETTRAIL_EMULATOR_FUNCTIONS_HOST;
for (const host of [authHost, firestoreHost, functionsHost]) assert.match(host || "", /^127\.0\.0\.1:[0-9]+$/);

const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const admin = initializeApp({ projectId: project }, "isolated-public-integration");
const adminAuth = getAuth(admin);
const db = getFirestore(admin);
const owner = { uid: "e2e-fixture-owner", email: "owner@assettrail.invalid", password: "demo-test-owner-credential", asset: "Owner synthetic cash", amount: 35000 };
const other = { uid: "e2e-fixture-other", email: "other@assettrail.invalid", password: "demo-test-other-credential", asset: "Other synthetic cash", amount: 18000 };
const storageKey = (uid) => `finance-ledger-retirement-v1:user:${uid}`;
const primaryRef = (uid) => db.doc(`users/${uid}/financeData/primary`);

const sdkVersion = JSON.parse(await readFile(join(root, "node_modules/firebase/package.json"), "utf8")).version;
const staticFiles = new Set(STATIC_SITE_FILES);

const originalHtml = await readFile(join(siteDir, "index.html"), "utf8");
// Test-only changes: allow exactly the temporary emulator origins and replace
// app loading with a wrapper that connects the vendored SDK to those emulators.
// The staging build itself is not edited.
const testHtml = originalHtml
  .replace(/<script(?: type="module")? src="app\.js[^"]*"><\/script>/, '<script type="module" src="test-bootstrap.js"></script>')
  .replace(/script-src [^;]+;/, "script-src 'self';")
  .replace(/connect-src [^;]+;/, `connect-src 'self' http://${authHost} http://${firestoreHost} http://${functionsHost};`)
  .replace(/frame-src [^;]+;/, "frame-src 'none';");

const bootstrap = `
import * as appSdk from "./assets/firebase-v${sdkVersion}/firebase-app.js";
import * as authSdk from "./assets/firebase-v${sdkVersion}/firebase-auth.js";
import * as firestoreSdk from "./assets/firebase-v${sdkVersion}/firebase-firestore.js";
import * as functionsSdk from "./assets/firebase-v${sdkVersion}/firebase-functions.js";
const fixture = new URL(location.href).searchParams.get("fixture") === "other" ? ${JSON.stringify(other)} : ${JSON.stringify(owner)};
if (window.firebaseConfig?.projectId !== ${JSON.stringify(project)}) throw new Error("Unexpected staging Firebase project");
window.firebaseConfig = { ...window.firebaseConfig, authDomain: "127.0.0.1" };
window.assetTrailCloudPushDelayMs = 15;
let localAuth;
let reauthCount = 0;
window.assetTrailFirebaseModules = {
  app: appSdk,
  auth: {
    ...authSdk,
    getAuth(app) {
      const instance = authSdk.getAuth(app);
      authSdk.connectAuthEmulator(instance, ${JSON.stringify("http://" + authHost)}, { disableWarnings: true });
      localAuth = instance;
      return instance;
    },
    signInWithPopup: (auth) => authSdk.signInWithEmailAndPassword(auth, fixture.email, fixture.password),
    getRedirectResult: async () => null,
    reauthenticateWithPopup: (user) => {
      reauthCount += 1;
      return authSdk.reauthenticateWithCredential(user, authSdk.EmailAuthProvider.credential(fixture.email, fixture.password));
    }
  },
  firestore: {
    ...firestoreSdk,
    getFirestore(app) {
      const instance = firestoreSdk.getFirestore(app);
      firestoreSdk.connectFirestoreEmulator(instance, "127.0.0.1", ${Number(firestoreHost.split(":")[1])});
      return instance;
    }
  },
  functions: {
    ...functionsSdk,
    getFunctions(app) {
      const instance = functionsSdk.getFunctions(app);
      functionsSdk.connectFunctionsEmulator(instance, "127.0.0.1", ${Number(functionsHost.split(":")[1])});
      return instance;
    }
  }
};
window.__localEmulatorFixture = { currentUid: () => localAuth?.currentUser?.uid || null, reauthCount: () => reauthCount };
await import("./app.js");
`;

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json"
};
const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, "http://127.0.0.1");
    if (pathname === "/") {
      response.setHeader("Content-Type", mime[".html"]); response.end(testHtml); return;
    }
    if (pathname === "/test-bootstrap.js") {
      response.setHeader("Content-Type", mime[".js"]); response.end(bootstrap); return;
    }
    const file = pathname.slice(1);
    if (!staticFiles.has(file) || !mime[extname(file)]) {
      response.writeHead(404); response.end(); return;
    }
    response.setHeader("Content-Type", mime[extname(file)]);
    // This directory contains only the reviewed staged files with synthetic
    // project configuration and local prices; never serve source or secrets.
    response.end(await readFile(join(siteDir, file)));
  } catch {
    response.writeHead(404); response.end();
  }
});

async function eventually(read, predicate, message, timeout = 25_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await read();
    if (predicate(result)) return result;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(message);
}

let browser;
const contexts = [];
try {
  await db.doc("system/publicAccessPolicy").set({ mode: "PILOT" });
  for (const fixture of [owner, other]) await adminAuth.createUser({ uid: fixture.uid, email: fixture.email, password: fixture.password });
  for (const fixture of [owner, other]) await db.doc(`users/${fixture.uid}/privateAccess/primary`).set({ enabled: true });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const allowedOrigins = new Set([origin, ...[authHost, firestoreHost, functionsHost].map(host => `http://${host}`)]);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  async function openFixture(fixture, { canErase = false } = {}) {
    const context = await browser.newContext();
    contexts.push(context);
    const external = [];
    const errors = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (allowedOrigins.has(url.origin)) return route.continue();
      external.push(url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", async dialog => {
      if (canErase && dialog.type() === "prompt" && /계정 삭제/.test(dialog.message())) await dialog.accept("계정 삭제");
      else { errors.push(dialog.message()); await dialog.dismiss(); }
    });
    await page.goto(origin + (fixture === other ? "?fixture=other" : "?fixture=owner"));
    await page.waitForFunction(() => document.querySelector("#syncStatus")?.textContent === "로그인 필요");
    await page.locator("#settingsBtn").click();
    await page.locator("#loginBtn").click();
    await page.waitForFunction(uid => window.__localEmulatorFixture?.currentUid() === uid, fixture.uid);
    await page.waitForFunction(() => document.querySelector("#syncStatus")?.textContent === "클라우드와 동기화됨");
    return { context, page, errors, external };
  }

  async function createCashAndSnapshot(session, fixture) {
    const { page } = session;
    await page.locator('.app-nav [data-nav-view="ASSETS"]').click();
    await page.locator("#toggleAssetFormBtn").click();
    await page.locator("#assetCategory").selectOption("CASH");
    await page.locator("#assetName").fill(fixture.asset);
    await page.locator("#assetAccount").fill("Synthetic account");
    await page.locator("#assetAmount").fill(String(fixture.amount));
    await page.locator("#saveAssetBtn").click();
    await eventually(() => primaryRef(fixture.uid).get(), snap => snap.exists && snap.data().assets.some(asset => asset.name === fixture.asset && asset.amount === fixture.amount), "cash asset reaches Firestore");
    await page.locator("#snapshotBtn").click();
    const snapshot = await eventually(() => primaryRef(fixture.uid).get(), snap => snap.data()?.historyMeta?.snapshotCount === 1, "snapshot reaches Firestore");
    const state = snapshot.data();
    const events = await primaryRef(fixture.uid).collection("ledgers").doc(state.ledgerMeta.activeLedgerId).collection("events").get();
    const chunks = await primaryRef(fixture.uid).collection("histories").doc(state.historyMeta.activeHistoryId).collection("chunks").get();
    assert.ok(events.size >= 1);
    assert.ok(chunks.size >= 1);
    await page.waitForFunction(() => document.querySelector("#syncStatus")?.textContent === "클라우드와 동기화됨");
    return { state, events: events.size, chunks: chunks.size };
  }

  const ownerSession = await openFixture(owner);
  const ownerSaved = await createCashAndSnapshot(ownerSession, owner);
  console.log("Owner signed in and saved cash, ledger and history using real SDK and PILOT rules.");
  await ownerSession.page.locator("#settingsBtn").click();
  await ownerSession.page.locator("#logoutBtn").click();
  await ownerSession.page.waitForFunction(() => window.__localEmulatorFixture.currentUid() === null && document.querySelector("#syncStatus").textContent === "로그인 필요");
  assert.ok(await ownerSession.page.evaluate(key => Boolean(localStorage.getItem(key)), storageKey(owner.uid)), "ordinary logout preserves cache");

  const otherSession = await openFixture(other);
  const otherSaved = await createCashAndSnapshot(otherSession, other);
  const cleanSession = await openFixture(owner, { canErase: true });
  await cleanSession.page.locator('.app-nav [data-nav-view="ASSETS"]').click();
  assert.match(await cleanSession.page.locator("#assetRows").innerText(), new RegExp(owner.asset));
  const restored = await cleanSession.page.evaluate(async key => {
    const raw = JSON.parse(localStorage.getItem(key));
    const adapter = window.AssetTrailHistoryRepository.createIndexedDbHistoryAdapter({ indexedDB });
    const bundle = await adapter.readActiveBundle(key);
    return { assets: raw.assets, eventCount: raw.events.length, snapshotCount: bundle.manifest.snapshotCount };
  }, storageKey(owner.uid));
  assert.equal(restored.assets.find(asset => asset.name === owner.asset)?.amount, owner.amount);
  assert.equal(restored.snapshotCount, 1);
  assert.equal(restored.eventCount, ownerSaved.events);
  console.log("Fresh browser context signed in and restored owner's cash, ledger and history.");

  await cleanSession.page.locator("#settingsBtn").click();
  await cleanSession.page.locator("#deleteAccountBtn").click();
  try {
    await cleanSession.page.waitForFunction(() => document.querySelector("#appNotice")?.textContent.includes("서버의 계정 및 데이터 삭제와"), null, { timeout: 30_000 });
  } catch (error) {
    const status = await cleanSession.page.evaluate(() => ({
      signedOut: window.__localEmulatorFixture?.currentUid() === null,
      appHidden: document.querySelector(".app")?.hidden,
      notice: document.querySelector("#appNotice")?.textContent,
      privacyLock: document.querySelector("#accountPrivacyLockMessage")?.textContent
    }));
    console.error("Synthetic deletion UI status:", JSON.stringify(status));
    throw error;
  }
  assert.equal(await cleanSession.page.evaluate(() => window.__localEmulatorFixture.currentUid()), null);
  assert.ok(await cleanSession.page.evaluate(() => window.__localEmulatorFixture.reauthCount()) >= 1);
  assert.equal((await primaryRef(owner.uid).get()).exists, false);
  assert.equal((await primaryRef(owner.uid).collection("ledgers").doc(ownerSaved.state.ledgerMeta.activeLedgerId).collection("events").get()).size, 0);
  assert.equal((await primaryRef(owner.uid).collection("histories").doc(ownerSaved.state.historyMeta.activeHistoryId).collection("chunks").get()).size, 0);
  assert.equal((await db.doc(`users/${owner.uid}/privateAccess/primary`).get()).exists, false);
  await assert.rejects(adminAuth.getUser(owner.uid), error => error.code === "auth/user-not-found");
  const device = await cleanSession.page.evaluate(async key => {
    const adapter = window.AssetTrailHistoryRepository.createIndexedDbHistoryAdapter({ indexedDB });
    return { primary: localStorage.getItem(key), activeBundle: await adapter.readActiveBundle(key), marker: localStorage.getItem(key + ":device-erasure-generation-v1") };
  }, storageKey(owner.uid));
  assert.equal(device.primary, null);
  assert.equal(device.activeBundle, null);
  assert.match(device.marker, /^done:/);

  assert.equal((await primaryRef(other.uid).get()).data().assets.find(asset => asset.name === other.asset).amount, other.amount);
  assert.equal((await primaryRef(other.uid).collection("ledgers").doc(otherSaved.state.ledgerMeta.activeLedgerId).collection("events").get()).size, otherSaved.events);
  assert.equal((await primaryRef(other.uid).collection("histories").doc(otherSaved.state.historyMeta.activeHistoryId).collection("chunks").get()).size, otherSaved.chunks);
  assert.equal((await adminAuth.getUser(other.uid)).uid, other.uid);
  assert.equal((await db.doc(`users/${other.uid}/privateAccess/primary`).get()).data().enabled, true);
  for (const session of [ownerSession, otherSession, cleanSession]) {
    assert.deepEqual(session.errors, []);
    assert.deepEqual(session.external, [], "browser connected only to loopback demo emulators");
  }
  console.log(`Real Firebase SDK ${sdkVersion} + Auth/Firestore/Functions emulators: login, cash/ledger/history save, clean-device restore, self-account erasure, other synthetic account preserved.`);
} finally {
  for (const context of contexts) await context.close();
  if (browser) await browser.close();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  await db.terminate();
  await deleteApp(admin);
}
