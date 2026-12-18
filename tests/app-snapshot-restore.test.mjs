import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import historyPrices from "../functions/historical-prices.js";

const { parseHistoryRequest, loadHistoricalPrices, yahooCloses } = historyPrices;
const initialNow = "2026-11-30T08:30:00Z";
const range = parseHistoryRequest({
  startDate: "2026-11-24", endDate: "2026-11-29", instruments: ["KRX:005930", "US:NVDA", "FX:USDKRW"]
}, Date.parse(initialNow));
assert.ok(range);
assert.equal(parseHistoryRequest({ startDate: "2026-11-24", endDate: "2026-11-30", instruments: ["KRX:005930"] }, Date.parse(initialNow)), null);
assert.equal(parseHistoryRequest({ startDate: "2026-11-24", endDate: "2026-11-29", instruments: ["US:../x"] }, Date.parse(initialNow)), null);

const unix = (date) => Date.parse(`${date}T15:00:00Z`) / 1000;
const dataBySymbol = {
  NVDA: { "2026-11-23": 10, "2026-11-24": 11, "2026-11-25": 12, "2026-11-27": 13 },
  "^GSPC": { "2026-11-23": 7000, "2026-11-24": 7100, "2026-11-25": 7200, "2026-11-27": 7300 },
  "KRW=X": { "2026-11-23": 1300, "2026-11-24": 1310, "2026-11-25": 1320, "2026-11-26": 1330, "2026-11-27": 1340 }
};
function chart(symbol, rows, splits = {}) {
  return { chart: { result: [{
    meta: { symbol, exchangeTimezoneName: symbol === "KRW=X" ? "Europe/London" : "America/New_York" },
    timestamp: Object.keys(rows).map(unix),
    indicators: { quote: [{ close: Object.values(rows) }] }, events: { splits }
  }] } };
}
assert.deepEqual(yahooCloses(chart("NVDA", { "2026-11-25": 12, "2026-11-27": 13 }, {
  later: { date: unix("2026-11-27"), numerator: 10, denominator: 1 }
}), "NVDA", range), { "2026-11-25": 120, "2026-11-27": 13 });

const historyPayload = await loadHistoricalPrices(range, async (input) => {
  const url = new URL(input);
  let result;
  if (url.hostname === "m.stock.naver.com") {
    result = [
      { localTradedAt: "2026-11-30", closePrice: "2,000" },
      { localTradedAt: "2026-11-27", closePrice: "1,050" },
      { localTradedAt: "2026-11-25", closePrice: "1,030" },
      { localTradedAt: "2026-11-24", closePrice: "1,020" }
    ];
  } else if (url.hostname === "api.stock.naver.com") {
    result = ["20261123", "20261124", "20261125", "20261126", "20261127"].map((localDate) => ({ localDate }));
  } else {
    const symbol = decodeURIComponent(url.pathname.split("/").at(-1));
    result = chart(symbol, dataBySymbol[symbol]);
  }
  return new Response(JSON.stringify(result));
});
assert.equal(historyPayload.prices["KRX:005930"]["2026-11-30"], undefined);
assert.equal(historyPayload.sessions.US.includes("2026-11-26"), false);
assert.equal(historyPayload.sessions.KRX.includes("2026-11-26"), true);

const dom = new JSDOM(readFileSync("index.html", "utf8"), {
  runScripts: "outside-only", url: "https://yjmoonn.github.io/assettrail/"
});
const { window } = dom;
const RealDate = window.Date;
let now = initialNow;
window.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return Date.parse(now); }
};
window.HTMLCanvasElement.prototype.getContext = () => null;
window.HTMLElement.prototype.scrollIntoView = () => {};
window.requestAnimationFrame = () => 0;
window.firebaseConfig = {};
const alerts = [];
window.alert = (message) => alerts.push(message);
const currentPrices = {
  generatedAt: initialNow,
  methodology: { priceBasis: "unadjusted_close", distributionTreatment: "excluded", valuationTiming: "LATEST_COMPLETED_SESSION" },
  finalCloseCertificate: {
    status: "FINAL_CLOSE", checkedAt: initialNow, validUntil: "2026-12-05T08:30:00Z",
    marketSessions: { KRX: "2026-11-30", US: "2026-11-27", FX: "2026-11-27" }
  },
  prices: {
    KRX: { "005930": { date: "2026-11-30", close: 2000, sessionStatus: "FINAL_CLOSE" } },
    US: { NVDA: { date: "2026-11-27", close: 13, sessionStatus: "FINAL_CLOSE" } }
  },
  fx: { USDKRW: { date: "2026-11-27", rate: 1340, sessionStatus: "FINAL_CLOSE" } }
};
window.fetch = async () => ({ ok: true, json: async () => currentPrices });
for (const path of ["ledger-engine.js", "history-repository.js"]) window.eval(readFileSync(path, "utf8"));
window.eval(`${readFileSync("app.js", "utf8")}
  window.testRestore = {
    seed(fetcher) {
      replaceState(migrateState({
        assets: [
          { id: "kr", name: "국내", type: "KRX", ticker: "005930", quantity: 2, averagePrice: 1000 },
          { id: "us", name: "미국", type: "US", ticker: "NVDA", quantity: 1, averagePrice: 10 },
          { id: "cash", name: "현금", type: "CASH", amount: 5000 }
        ],
        snapshots: [{ id: "manual-anchor", source: "QUICK_SNAPSHOT", createdAt: "2026-11-23T10:00:00Z", total: 19000 }],
        meta: { lastSavedAt: "2026-11-23T10:00:00Z" }
      }));
      appendLedgerEvents([{
        eventId: "deposit", type: "DEPOSIT", accountId: accountIdForAsset(state.assets[2]), cashAssetId: "cash",
        cashAccountId: accountIdForAsset(state.assets[2]),
        tradeDate: "2026-11-25", settlementDate: "2026-11-25", sequence: 1, amount: 2500, currency: "KRW", fxRate: 1
      }]);
      cloud.user = { uid: "test-account" };
      cloud.getHistoricalPrices = fetcher;
    },
    seedOlderGaps(snapshots, fetcher, ledgerStart = "2026-09-29") {
      replaceState(migrateState({
        assets: [{ id: "kr", name: "국내", type: "KRX", ticker: "005930", quantity: 2, averagePrice: 1000 }],
        snapshots,
        meta: { lastSavedAt: ledgerStart + "T10:00:00Z" }
      }));
      cloud.user = { uid: "test-account" };
      cloud.getHistoricalPrices = fetcher;
    },
    setFetcher(fetcher) { cloud.getHistoricalPrices = fetcher; },
    changeAccount() { cloud.authGeneration += 1; },
    saved() { return JSON.stringify(state.snapshots); },
    previewRestore(today) { return restoreMissingSnapshots(today, () => true); },
    showHistory() { setActiveView("JOURNAL"); renderHistory(); },
    latestAiReview() { return latestAiReviewSnapshot()?.id; },
    ready() { return historyStorage.ready && priceBook.loaded; },
    busy() { return snapshotSaveInFlight; }
  };
`);
const api = window.testRestore;
await waitFor(() => api.ready());
// Count each date once, even when several inputs are unavailable.
api.seed(async () => { throw new Error("offline"); });
const offline = await api.previewRestore("2026-11-30");
assert.equal(offline.reasons.get("과거 시세 조회 실패 · FX:USDKRW").count, 6);
const partial = structuredClone(historyPayload);
delete partial.prices["FX:USDKRW"]["2026-11-27"];
api.setFetcher(async () => ({ data: partial }));
const mixed = await api.previewRestore("2026-11-30");
assert.equal(mixed.skipped, 3);
assert.equal(mixed.reasons.get("KRX 005930 종가 누락 또는 오류").count, 1);
const fx = mixed.reasons.get("원·달러 환율 누락 또는 오류");
assert.equal(fx.count, 2);
assert.deepEqual(JSON.parse(JSON.stringify(fx.ranges)), [{ start: "2026-11-28", end: "2026-11-29" }]);
const requested = [];
api.seed(async (request) => { requested.push(request); return { data: historyPayload }; });
const saved = () => JSON.parse(api.saved());
const restored = (day) => saved().find((entry) => entry.id === `daily-close-2026-11-${day}`);
const button = window.document.querySelector("#snapshotBtn");
async function waitFor(predicate) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Snapshot save did not complete");
}
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(requested.length, 1);
assert.deepEqual([...requested[0].instruments].sort(), ["FX:USDKRW", "KRX:005930", "US:NVDA"]);
assert.equal(restored("24").total, 2 * 1020 + 10 * 1300 + 5000);
assert.equal(restored("25").total, 2 * 1030 + 11 * 1310 + 7500);
assert.equal(restored("26"), undefined);
assert.equal(restored("27").total, 2 * 1050 + 12 * 1330 + 7500);
assert.equal(restored("28").total, 2 * 1050 + 13 * 1340 + 7500);
assert.equal(restored("29").total, restored("28").total);
assert.equal(saved().at(-1).total, 2 * 2000 + 13 * 1340 + 7500);
assert.equal(api.latestAiReview(), saved().at(-1).id);
api.showHistory();
assert.match(window.document.querySelector("#historyRows").textContent, /과거 종가 복원/);
assert.match(window.document.querySelector("#appNotice").textContent, /복원 대기 1일/);
assert.match(window.document.querySelector("#appNotice details").textContent, /005930 종가 누락 또는 오류 · 1일2026-11-26/);

// Same Seoul day: replace the value and timestamp without breaking links.
const firstDay = saved().at(-1);
const beforeCount = saved().length;
now = "2026-11-30T14:59:59Z";
currentPrices.prices.KRX["005930"].close = 2100;
window.document.querySelector("#snapshotNote").value = "마감 점검";
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(saved().length, beforeCount);
assert.equal(saved().at(-1).id, firstDay.id);
assert.equal(saved().at(-1).total, firstDay.total + 200);
assert.equal(saved().at(-1).createdAt, "2026-11-30T14:59:59.000Z");
assert.match(window.document.querySelector("#appNotice").textContent, /갱신했습니다/);
button.click();
await waitFor(() => !api.busy());
assert.equal(saved().at(-1).note, "마감 점검");
assert.equal(saved().length, beforeCount);
currentPrices.prices.KRX["005930"].close = 2000;

// Midnight in Seoul creates a different day, even though UTC has not changed.
now = "2026-11-30T15:00:00Z";
historyPayload.prices["KRX:005930"]["2026-11-26"] = 1040;
button.click();
await waitFor(() => !api.busy());
assert.equal(requested.at(-1).startDate, "2026-11-26");
assert.notEqual(saved().at(-1).id, firstDay.id);
assert.equal(saved().length, beforeCount + 2); // New day and one recovered gap.
assert.equal(restored("26").total, 2 * 1040 + 12 * 1320 + 7500);
assert.equal(saved().filter((entry) => entry.id.startsWith("daily-close-")).length, 6);
assert.doesNotMatch(window.document.querySelector("#appNotice").textContent, /복원 대기/);
assert.equal(window.document.querySelector("#appNotice details"), null);

// No previous account's pending result may write to a newly selected account.
now = "2026-12-03T08:30:00Z";
currentPrices.finalCloseCertificate.marketSessions = { KRX: "2026-12-03", US: "2026-12-02", FX: "2026-12-02" };
currentPrices.prices.KRX["005930"].date = "2026-12-03";
currentPrices.prices.US.NVDA.date = "2026-12-02";
currentPrices.fx.USDKRW.date = "2026-12-02";
let complete;
api.setFetcher(() => new Promise((resolve) => { complete = resolve; }));
const beforeRace = api.saved();
button.click();
await waitFor(() => complete);
api.changeAccount();
complete({ data: historyPayload });
await waitFor(() => !api.busy());
assert.equal(api.saved(), beforeRace);
assert.match(alerts.at(-1), /계정·자산·기록 또는 날짜가 바뀌었습니다/);

// Old holes must be found even if a later direct record exists and no previous
// pending marker is present. Use many occupied dates so only three gaps need
// to be restored, including one which cannot yet be valued on the first pass.
now = initialNow;
currentPrices.finalCloseCertificate.marketSessions = { KRX: "2026-11-30", US: "2026-11-27", FX: "2026-11-27" };
currentPrices.prices.KRX["005930"].date = "2026-11-30";
currentPrices.prices.US.NVDA.date = "2026-11-27";
currentPrices.fx.USDKRW.date = "2026-11-27";
alerts.length = 0;
const oldMissingDates = new Set(["2026-09-30", "2026-10-15", "2026-11-10"]);
const oldSnapshots = [];
const oldSessions = [];
const oldCloses = {};
for (let ms = Date.parse("2026-09-29T00:00:00Z"); ms <= Date.parse("2026-11-29T00:00:00Z"); ms += 86_400_000) {
  const date = new Date(ms).toISOString().slice(0, 10);
  if (![0, 6].includes(new Date(ms).getUTCDay())) {
    oldSessions.push(date);
    oldCloses[date] = 1000 + oldSessions.length;
  }
  if (oldMissingDates.has(date)) continue;
  const alreadyRestored = date === "2026-10-01";
  oldSnapshots.push({
    id: alreadyRestored ? `daily-close-${date}` : `manual-${date}`,
    source: date === "2026-11-02" ? "MONTHLY_REVIEW" : "QUICK_SNAPSHOT",
    createdAt: alreadyRestored ? `${date}T14:59:59.999Z` : `${date}T10:00:00Z`,
    note: alreadyRestored ? "이미 복원됨" : `기존 ${date} 기록`,
    total: 7777
  });
}
oldSnapshots.push({ id: "additional-manual-same-day", source: "QUICK_SNAPSHOT", createdAt: "2026-11-29T12:00:00Z", total: 8888 });
const originalCloses = { ...oldCloses };
delete oldCloses["2026-10-15"];
const oldRequests = [];
api.seedOlderGaps(oldSnapshots, async (request) => {
  oldRequests.push(request);
  return { data: { retrievedAt: initialNow, sessions: { KRX: oldSessions }, prices: { "KRX:005930": oldCloses } } };
});
const previousSnapshotsById = new Map(saved().map((entry) => [entry.id, entry]));
const getOldSnapshot = (date) => saved().find((entry) => entry.id === `daily-close-${date}`);
function assertOriginalSnapshotsUnchanged() {
  const entries = saved();
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  assert.equal(byId.size, entries.length, "No snapshot ID may be duplicated");
  for (const [id, previous] of previousSnapshotsById) assert.deepEqual(byId.get(id), previous, `Existing snapshot ${id} changed`);
  assert.equal(entries.filter((entry) => entry.id.startsWith("daily-close-")).length,
    1 + [...oldMissingDates].filter((date) => getOldSnapshot(date)).length,
    "Only initially missing dates may receive new restored records");
}
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(oldRequests.length, 1, "A recent direct record must not hide older missing dates");
assert.equal(oldRequests[0].startDate, "2026-09-30");
assert.ok(oldRequests[0].endDate >= "2026-11-10");
assert.deepEqual([...oldRequests[0].instruments], ["KRX:005930"]);
assert.equal(getOldSnapshot("2026-09-30").total, 2 * originalCloses["2026-09-30"]);
assert.equal(getOldSnapshot("2026-10-15"), undefined);
assert.equal(getOldSnapshot("2026-11-10").total, 2 * originalCloses["2026-11-10"]);
assertOriginalSnapshotsUnchanged();
assert.match(window.document.querySelector("#appNotice").textContent, /복원 대기 1일/);
const previouslyRestored = ["2026-09-30", "2026-11-10"].map((date) => getOldSnapshot(date));

// Retrying on the same day should request from the remaining gap, preserve
// successful past records, and update the existing manual observation.
oldCloses["2026-10-15"] = originalCloses["2026-10-15"];
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(oldRequests.length, 2);
assert.equal(oldRequests[1].startDate, "2026-10-15");
assert.equal(getOldSnapshot("2026-10-15").total, 2 * originalCloses["2026-10-15"]);
assert.deepEqual(["2026-09-30", "2026-11-10"].map((date) => getOldSnapshot(date)), previouslyRestored);
assertOriginalSnapshotsUnchanged();
assert.doesNotMatch(window.document.querySelector("#appNotice").textContent, /복원 대기/);

const completeBefore = saved();
window.document.querySelector("#snapshotNote").value = "오늘 최신 기록";
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(oldRequests.length, 2, "No historical API call when dates are already occupied");
const completeAfter = saved();
assert.equal(completeAfter.length, completeBefore.length, "A repeated manual save updates the same day");
assertOriginalSnapshotsUnchanged();
assert.equal(completeAfter.at(-1).id, completeBefore.at(-1).id);
assert.equal(completeAfter.at(-1).note, "오늘 최신 기록");
assert.deepEqual(completeAfter.slice(0, -1), completeBefore.slice(0, -1));
window.document.querySelector("#appNotice button").click();
await waitFor(() => window.document.querySelector("#appNotice").hidden);
assert.deepEqual(saved(), completeBefore);

// The old manual total alone does not establish historical holdings before
// the ledger baseline. Leave the unverifiable pre-ledger gap pending, but use
// actual opening postings to restore the October and November gaps.
const preLedgerRequests = [];
api.seedOlderGaps(oldSnapshots, async (request) => {
  preLedgerRequests.push(request);
  return { data: { retrievedAt: initialNow, sessions: { KRX: oldSessions }, prices: { "KRX:005930": originalCloses } } };
}, "2026-10-02");
const preLedgerBefore = saved();
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(preLedgerRequests.length, 1);
assert.equal(preLedgerRequests[0].startDate, "2026-10-15", "No price fetch for unverifiable pre-ledger dates");
assert.equal(getOldSnapshot("2026-09-30"), undefined, "Legacy total without holdings is not a zero-valued or estimated portfolio");
assert.equal(getOldSnapshot("2026-10-15").total, 2 * originalCloses["2026-10-15"]);
assert.equal(getOldSnapshot("2026-11-10").total, 2 * originalCloses["2026-11-10"]);
assert.match(window.document.querySelector("#appNotice").textContent, /복원 대기 1일/);
assert.match(window.document.querySelector("#appNotice details").textContent, /당시 보유 내역 확인 불가 · 1일2026-09-30/);
for (const previous of preLedgerBefore) assert.deepEqual(saved().find((entry) => entry.id === previous.id), previous);
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(preLedgerRequests.length, 1, "Do not repeatedly fetch prices for a gap lacking holdings evidence");
assert.equal(getOldSnapshot("2026-09-30"), undefined);
assert.match(window.document.querySelector("#appNotice").textContent, /복원 대기 1일/);

// A trusted stored valuation CAN establish an earlier holding quantity. The
// restored day must use those historical holdings, not today's 2 shares.
const valuedAnchorPrice = originalCloses["2026-09-29"];
const valuedSnapshots = oldSnapshots.map((snapshot) => snapshot.id === "manual-2026-09-29" ? {
  ...snapshot,
  total: 3 * valuedAnchorPrice,
  typeTotals: { KRX: 3 * valuedAnchorPrice },
  valuation: {
    schemaVersion: "assettrail.snapshot-valuation.v2",
    priceBookGeneratedAt: "2026-09-29T08:00:00Z",
    priceBasis: "UNADJUSTED_CLOSE",
    distributionTreatment: "EXCLUDED",
    valuationTiming: "LATEST_COMPLETED_SESSION",
    fx: {},
    positions: [{ assetId: "kr", assetType: "KRX", accountClass: "GENERAL", accountName: "과거 계좌", ticker: "005930",
      valuationMode: "FINAL_CLOSE", sessionStatus: "FINAL_CLOSE", quantity: 3, appliedPrice: valuedAnchorPrice,
      priceCurrency: "KRW", priceAsOf: "2026-09-29", marketValueKRW: 3 * valuedAnchorPrice }]
  }
} : snapshot);
api.seedOlderGaps(valuedSnapshots, async () => ({
  data: { retrievedAt: initialNow, sessions: { KRX: oldSessions }, prices: { "KRX:005930": originalCloses } }
}), "2026-10-02");
const valuedBefore = saved();
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
const earlyRestored = getOldSnapshot("2026-09-30");
assert.equal(earlyRestored.total, 3 * originalCloses["2026-09-30"]);
assert.equal(earlyRestored.valuation.positions[0].quantity, 3);
assert.equal(earlyRestored.valuation.positions[0].accountName, "과거 계좌");
assert.ok(earlyRestored.qualityIssues.some((issue) => issue.includes("원장 기준일 이전")));
assert.equal(getOldSnapshot("2026-10-15").total, 2 * originalCloses["2026-10-15"]);
assert.doesNotMatch(window.document.querySelector("#appNotice").textContent, /복원 대기/);
for (const previous of valuedBefore) assert.deepEqual(saved().find((entry) => entry.id === previous.id), previous);

// A manual-only anchor needs no historical API, but must reconcile to its
// stored total and must not contain an unconfirmed cash balance.
const cashAnchor = {
  id: "cash-anchor", source: "QUICK_SNAPSHOT", createdAt: "2026-09-29T10:00:00Z", total: 4200, typeTotals: { CASH: 4200 },
  valuation: { schemaVersion: "assettrail.snapshot-valuation.v2", priceBookGeneratedAt: null, priceBasis: "NOT_APPLICABLE",
    distributionTreatment: "NOT_APPLICABLE", valuationTiming: "MANUAL_AMOUNT_ONLY", fx: {},
    positions: [{ assetId: "prior-cash", assetType: "CASH", accountClass: "GENERAL", accountName: "이전 현금",
      valuationMode: "MANUAL_AMOUNT", marketValueKRW: 4200 }] }
};
let manualOnlyRequests = 0;
const unexpectedHistoricalFetch = async () => { manualOnlyRequests += 1; return { data: {} }; };
for (const { snapshot, expected } of [
  { snapshot: cashAnchor, expected: 4200 },
  { snapshot: { ...cashAnchor, total: 1 }, expected: null },
  { snapshot: { ...cashAnchor, qualityIssues: ["이전 현금 예수금 잔액 미확인 · 거래 증감만 포함"] }, expected: null }
]) {
  api.seedOlderGaps([snapshot], unexpectedHistoricalFetch, "2026-10-02");
  const preview = await api.previewRestore("2026-10-01");
  if (expected !== null) {
    assert.equal(preview.snapshots.length, 1);
    assert.equal(preview.snapshots[0].total, expected);
    assert.ok(preview.snapshots[0].qualityIssues.some((issue) => issue.includes("원장 기준일 이전")));
    assert.equal(preview.pending, null);
  } else {
    assert.equal(preview.snapshots.length, 0);
    assert.equal(preview.pending, "2026-09-30");
  }
}
assert.equal(manualOnlyRequests, 0);

// Force a quota failure only when a batch of restored days is included.
const memory = window.AssetTrailHistoryRepository.createMemoryHistoryAdapter();
let quotaWrites = 0;
window.assetTrailHistoryAdapterFactory = () => ({
  ...memory,
  async writeBundle(scope, bundle) {
    if (bundle.manifest.snapshotCount > 2 && !quotaWrites++) {
      throw new window.DOMException("quota", "QuotaExceededError");
    }
    return memory.writeBundle(scope, bundle);
  }
});
api.seed(async () => ({ data: historyPayload }));
await window.eval("initializeLocalHistoryStorage({ok: true, raw: null})");
api.seed(async () => ({ data: historyPayload }));
alerts.length = 0;
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(quotaWrites, 1);
assert.equal(saved().length, 2);
assert.equal(saved()[0].id, "manual-anchor");
assert.match(window.document.querySelector("#appNotice details").textContent, /저장 공간 부족으로 복원 보류 · 6일/);
button.click();
await waitFor(() => !api.busy());
assert.deepEqual(alerts, []);
assert.equal(saved().filter((entry) => entry.id.startsWith("daily-close-")).length, 6);
assert.equal(window.document.querySelector("#appNotice details"), null);

window.close();
console.log("Snapshot restoration, older gaps, missing-day retry, holidays, and account races passed.");
