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
    setFetcher(fetcher) { cloud.getHistoricalPrices = fetcher; },
    changeAccount() { cloud.authGeneration += 1; },
    saved() { return JSON.stringify(state.snapshots); },
    showHistory() { setActiveView("JOURNAL"); renderHistory(); },
    latestAiReview() { return latestAiReviewSnapshot()?.id; },
    ready() { return historyStorage.ready && priceBook.loaded; },
    busy() { return snapshotSaveInFlight; }
  };
`);
const api = window.testRestore;
await waitFor(() => api.ready());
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

// Retry an older gap after a newer manual save and keep already restored points stable.
now = "2026-12-01T08:30:00Z";
historyPayload.prices["KRX:005930"]["2026-11-26"] = 1040;
button.click();
await waitFor(() => !api.busy());
assert.equal(requested[1].startDate, "2026-11-26");
assert.equal(restored("26").total, 2 * 1040 + 12 * 1320 + 7500);
assert.equal(saved().filter((entry) => entry.id.startsWith("daily-close-")).length, 6);
assert.doesNotMatch(window.document.querySelector("#appNotice").textContent, /복원 대기/);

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

window.close();
console.log("Snapshot restoration, missing-day retry, holidays, and account races passed.");
