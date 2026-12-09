import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const html = readFileSync("index.html", "utf8");
const appCode = [
  readFileSync("ledger-engine.js", "utf8"),
  readFileSync("account-erasure-engine.js", "utf8"),
  readFileSync("app.js", "utf8"),
  `window.__erasureTest = {
    completeCloudSignIn,
    defaultState,
    startAccountErasure,
    openJournalAiPreview,
    elapseIdlePeriod() {
      saveIdlePrivacyActivity(cloud.user.uid, Date.now() - IDLE_PRIVACY_LOCK_MS);
      stopIdlePrivacyTimer(); // restart reads the last activity from session storage
      updateIdlePrivacyTimer();
    },
    snapshot() {
      return {
        ready: cloud.ready,
        scope: activeStorageKey,
        uid: cloud.user?.uid || null,
        locked: accountScopeLocked,
        authHold: accountAuthHold,
        inFlight: accountErasureInFlight
      };
    }
  };`
].join("\n");

const STORAGE_KEY = "finance-ledger-retirement-v1";
const UID = "fixture-owner";
const OWNER_KEY = `${STORAGE_KEY}:user:${UID}`;
const OTHER_KEY = `${STORAGE_KEY}:user:fixture-other`;
const CASH_DATE = "2026-08-07T00:00:00.000Z";
const clone = (value) => JSON.parse(JSON.stringify(value));

function canvasContext() {
  return {
    arc() {}, beginPath() {}, clearRect() {}, closePath() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    fill() {}, fillRect() {}, fillText() {}, lineTo() {},
    measureText: (text) => ({ width: String(text).length * 7 }),
    moveTo() {}, rect() {}, restore() {}, roundRect() {}, save() {},
    setLineDash() {}, setTransform() {}, stroke() {}, strokeRect() {}
  };
}

async function waitUntil(window, predicate, message) {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (predicate()) return;
    await new Promise((resolve) => window.setTimeout(resolve, 5));
  }
  assert.fail(message);
}

// All platform calls and account data below are local synthetic fixtures.
// No deployed endpoint, real authentication, or production storage is involved.
async function createHarness({ unavailable = false } = {}) {
  const dom = new JSDOM(html, {
    pretendToBeVisual: true,
    runScripts: "outside-only",
    url: "https://assettrail-test.example.invalid/"
  });
  const { window } = dom;
  const calls = [];
  const consoleErrors = [];
  let consent = "계정 삭제";
  let authCallback = null;
  let remote = null;
  const user = {
    uid: UID,
    email: "fixture-owner@example.invalid",
    async getIdToken(forceRefresh) {
      calls.push("refresh-token");
      assert.equal(forceRefresh, true);
      return "synthetic-token";
    }
  };
  const auth = { currentUser: null };
  window.HTMLCanvasElement.prototype.getContext = canvasContext;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.console.error = (...args) => { consoleErrors.push(args); };
  window.console.warn = () => {};
  window.prompt = () => { calls.push("consent"); return consent; };
  window.alert = () => { assert.fail("Unexpected user alert"); };
  window.confirm = () => { assert.fail("Unexpected confirmation"); };
  window.fetch = async () => ({
    ok: true,
    json: async () => ({
      generatedAt: CASH_DATE,
      fx: {},
      prices: { KRX: {}, US: {} },
      errors: []
    })
  });

  window.eval(readFileSync("history-repository.js", "utf8"));
  const history = window.AssetTrailHistoryRepository.createMemoryHistoryAdapter();
  window.assetTrailHistoryAdapterFactory = () => history;
  window.firebaseConfig = {
    apiKey: "fixture",
    authDomain: "fixture.example.invalid",
    projectId: "demo-assettrail-erasure",
    appId: "fixture"
  };

  window.assetTrailFirebaseModules = {
    app: { initializeApp: () => ({}) },
    auth: {
      getAuth: () => auth,
      browserSessionPersistence: {},
      setPersistence: async () => {},
      GoogleAuthProvider: class GoogleAuthProvider {},
      getRedirectResult: async () => null,
      onAuthStateChanged: (_auth, callback) => { authCallback = callback; return () => {}; },
      reauthenticateWithPopup: async (reauthUser) => {
        assert.equal(reauthUser, user);
        assert.equal(auth.currentUser, user);
        calls.push("reauthenticate");
        return { user };
      },
      signOut: async () => {
        assert.equal(auth.currentUser, user);
        calls.push("sign-out");
        auth.currentUser = null;
        authCallback?.(null);
      }
    },
    firestore: {
      getFirestore: () => ({}),
      doc: (_db, ...parts) => ({ path: parts.join("/") }),
      collection: (_db, ...parts) => ({ path: parts.join("/") }),
      getDoc: async () => ({
        exists: () => Boolean(remote),
        data: () => clone(remote)
      }),
      getDocs: async () => ({ forEach() {} }),
      runTransaction: async () => { assert.fail("Unexpected cloud write"); },
      setDoc: async () => { assert.fail("Unexpected cloud write"); }
    },
    functions: {
      getFunctions: () => ({}),
      httpsCallable: (_functions, name) => async (payload) => {
        assert.equal(name, "deleteMyAccount");
        calls.push("erase");
        assert.deepEqual(clone(payload), { expectedUid: UID });
        assert.equal(auth.currentUser, user);
        assert.equal(window.document.querySelector(".app").hidden, true);
        assert.equal(window.document.querySelector("#accountPrivacyLock").hidden, false);
        assert.ok(window.localStorage.getItem(OWNER_KEY), "local copy retained before server confirmation");
        if (unavailable) throw new Error("Synthetic service unavailable");
        return { data: { ok: true, status: "deleted" } };
      }
    }
  };

  window.eval(appCode);
  const api = window.__erasureTest;
  await waitUntil(window, () => api.snapshot().ready && authCallback, "mock SDK initialization");
  const owner = clone(api.defaultState());
  owner.assets = [{
    id: "fixture-cash",
    name: "Fixture cash",
    type: "CASH",
    ticker: "",
    account: "Fixture account",
    amount: 10000,
    quantity: 0,
    averagePrice: 0
  }];
  owner.meta.cloudRevision = 1;
  owner.meta.lastSavedAt = CASH_DATE;
  remote = { ...clone(owner), revision: 1, updatedAt: CASH_DATE };
  window.localStorage.setItem(OWNER_KEY, JSON.stringify(owner));

  // Another synthetic account has its own local primary/backup/history data.
  const otherPrimary = JSON.stringify(clone(api.defaultState()));
  const otherBackup = JSON.stringify({ fixture: "unrelated-backup" });
  window.localStorage.setItem(OTHER_KEY, otherPrimary);
  window.localStorage.setItem(`${OTHER_KEY}:migration-backup:v9-to-v11`, otherBackup);
  const otherBundle = window.AssetTrailHistoryRepository.createHistoryBundle(
    window.JSON.parse('{"snapshots":[],"performanceObservations":[]}'),
    window.JSON.parse(JSON.stringify({ historyId: "fixture-other-history", updatedAt: CASH_DATE }))
  );
  await history.writeBundle(OTHER_KEY, otherBundle);
  await history.setActiveHistoryId(OTHER_KEY, otherBundle.manifest.historyId);

  auth.currentUser = user;
  await api.completeCloudSignIn(user);
  assert.equal(api.snapshot().uid, UID);
  assert.equal(api.snapshot().scope, OWNER_KEY);
  assert.equal(api.snapshot().locked, false);
  assert.equal(window.document.querySelector("#deleteAccountBtn").hidden, false);
  assert.equal(window.document.querySelector("#deleteAccountBtn").disabled, false);
  assert.ok(await history.readActiveBundle(OWNER_KEY));
  const ownerBackupKeys = [
    `${OWNER_KEY}:migration-backup:v9-to-v11`,
    `${OWNER_KEY}:external-data-v1`,
    `${OWNER_KEY}:etf-catalog-v1`
  ];
  for (const key of ownerBackupKeys) window.localStorage.setItem(key, "{}");

  return {
    dom, window, api, auth, history, calls, ownerBackupKeys, consoleErrors,
    otherPrimary, otherBackup, otherBundle,
    setConsent(value) { consent = value; }
  };
}

{
  const h = await createHarness();
  try {
    // Cancellation must not trigger reauthentication, cloud deletion or local changes.
    h.setConsent("");
    await h.api.startAccountErasure();
    assert.deepEqual(h.calls, ["consent"]);
    assert.equal(h.api.snapshot().locked, false);
    assert.ok(h.window.localStorage.getItem(OWNER_KEY));

    h.setConsent("계정 삭제");
    h.calls.length = 0;
    await h.api.startAccountErasure();
    assert.deepEqual(h.calls, ["consent", "reauthenticate", "refresh-token", "erase", "sign-out"]);
    assert.equal(h.auth.currentUser, null);
    assert.equal(h.api.snapshot().uid, null);
    assert.equal(h.api.snapshot().scope, STORAGE_KEY);
    assert.equal(h.api.snapshot().locked, false);
    assert.equal(h.window.document.querySelector(".app").hidden, false);
    assert.equal(h.window.document.querySelector("#accountPrivacyLock").hidden, true);
    assert.match(h.window.document.querySelector("#appNotice").textContent, /서버의 계정 및 데이터 삭제와 현재 탭에서 관리하는 브라우저 사용자 데이터 정리를 확인/);
    assert.equal(h.window.localStorage.getItem(OWNER_KEY), null);
    for (const key of h.ownerBackupKeys) assert.equal(h.window.localStorage.getItem(key), null);
    assert.equal(await h.history.readActiveBundle(OWNER_KEY), null);
    assert.equal(h.window.localStorage.getItem(OTHER_KEY), h.otherPrimary);
    assert.equal(h.window.localStorage.getItem(`${OTHER_KEY}:migration-backup:v9-to-v11`), h.otherBackup);
    assert.equal((await h.history.readActiveBundle(OTHER_KEY)).manifest.historyId, h.otherBundle.manifest.historyId);
    assert.deepEqual(h.consoleErrors, []);
  } finally {
    h.dom.window.close();
  }
}

{
  const h = await createHarness({ unavailable: true });
  try {
    const primaryBefore = h.window.localStorage.getItem(OWNER_KEY);
    const historyBefore = await h.history.readActiveBundle(OWNER_KEY);
    await h.api.startAccountErasure();
    assert.deepEqual(h.calls, ["consent", "reauthenticate", "refresh-token", "erase"]);
    assert.equal(h.api.snapshot().uid, UID);
    assert.equal(h.api.snapshot().locked, true);
    assert.equal(h.api.snapshot().authHold, true);
    assert.equal(h.window.document.querySelector(".app").hidden, true);
    assert.match(h.window.document.querySelector("#accountPrivacyLockMessage").textContent, /서버의 계정 삭제 완료를 확인하지 못했습니다/);
    assert.equal(h.window.localStorage.getItem(OWNER_KEY), primaryBefore);
    for (const key of h.ownerBackupKeys) assert.equal(h.window.localStorage.getItem(key), "{}");
    assert.equal((await h.history.readActiveBundle(OWNER_KEY)).manifest.historyId, historyBefore.manifest.historyId);
    assert.equal(h.window.localStorage.getItem(OTHER_KEY), h.otherPrimary);
    assert.deepEqual(h.consoleErrors, []);
  } finally {
    h.dom.window.close();
  }
}

console.log("App account erasure consent, fresh authentication, local scope cleanup and unavailable-service tests passed.");

{
  const h = await createHarness();
  try {
    h.api.elapseIdlePeriod();
    assert.equal(h.api.snapshot().locked, true);
    assert.equal(h.window.document.querySelector(".app").hidden, true);
    assert.match(h.window.document.querySelector("#accountPrivacyLockMessage").textContent, /15분/);
    assert.ok(h.window.localStorage.getItem(OWNER_KEY));
    const reauthenticate = [...h.window.document.querySelectorAll("#accountPrivacyLockActions button")]
      .find((button) => button.textContent === "Google로 다시 인증");
    assert.ok(reauthenticate);
    reauthenticate.click();
    await waitUntil(h.window, () => !h.api.snapshot().locked, "idle screen returns after recent reauthentication");
    assert.equal(h.api.snapshot().uid, UID);
    assert.deepEqual(h.calls, ["reauthenticate", "refresh-token"]);
    assert.ok(h.window.localStorage.getItem(OWNER_KEY));
    assert.deepEqual(h.consoleErrors, []);
  } finally {
    h.dom.window.close();
  }
}
console.log("Idle privacy lock and reauthentication tests passed.");

{
  const h = await createHarness();
  try {
    const clipboard = [];
    Object.defineProperty(h.window.navigator, "clipboard", { value: { writeText: async (text) => clipboard.push(text) } });
    const fixture = { id: "journal-fixture", name: "Synthetic investment", ticker: "TEST", reason: "synthetic note" };
    h.api.openJournalAiPreview(fixture);
    const textarea = h.window.document.querySelector("#aiJournalPreviewText");
    assert.match(textarea.value, /synthetic note/);
    assert.deepEqual(clipboard, []);
    h.window.document.querySelector("#aiJournalPreviewCancel").click();
    assert.equal(textarea.value, "");
    assert.deepEqual(clipboard, []);
    h.api.openJournalAiPreview(fixture);
    textarea.value = "Edited synthetic review question";
    h.window.document.querySelector("#aiJournalPreviewCopy").click();
    await waitUntil(h.window, () => clipboard.length === 1, "confirmed clipboard copy");
    assert.deepEqual(clipboard, ["Edited synthetic review question"]);
    assert.equal(textarea.value, "");
    h.api.openJournalAiPreview(fixture);
    h.api.elapseIdlePeriod();
    assert.equal(textarea.value, "", "privacy lock clears the journal preview");
    assert.equal(h.window.document.querySelector("#aiJournalPreviewDialog").open, false);
    assert.deepEqual(clipboard, ["Edited synthetic review question"]);
  } finally {
    h.dom.window.close();
  }
}
console.log("Journal AI disclosure preview and explicit clipboard confirmation passed.");
