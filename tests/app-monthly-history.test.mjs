import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const now = "2026-12-07T08:30:00Z";
const dom = new JSDOM(readFileSync("index.html", "utf8"), {
  runScripts: "outside-only",
  pretendToBeVisual: true,
  url: "https://yjmoonn.github.io/assettrail/"
});
const { window } = dom;
const { document } = window;
const RealDate = window.Date;
window.Date = class FixedDate extends RealDate {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return Date.parse(now); }
};
window.HTMLCanvasElement.prototype.getContext = () => null;
window.HTMLElement.prototype.scrollIntoView = () => {};
window.requestAnimationFrame = () => 0;
window.firebaseConfig = {};
const alerts = [];
window.alert = (message) => alerts.push(String(message));
window.confirm = () => true;
window.fetch = async () => ({ ok: true, json: async () => ({
  generatedAt: now, prices: { KRX: {}, US: {} }, fx: {}, errors: []
}) });
for (const file of ["ledger-engine.js", "history-repository.js"]) {
  window.eval(readFileSync(file, "utf8"));
}
window.eval(`${readFileSync("app.js", "utf8")}
  const monthlyTestChartCalls = [];
  const originalMonthlyTestDraw = drawChart;
  drawChart = function(snapshots = state.snapshots) {
    monthlyTestChartCalls.push(snapshots.map((snapshot) => snapshot.id));
    return originalMonthlyTestDraw(snapshots);
  };
  window.monthlyHistoryTest = {
    ready() { return historyStorage.ready && priceBook.loaded; },
    seed(snapshots) {
      replaceState(migrateState({ snapshots }));
      sortSnapshotsCanonical();
      setActiveView("JOURNAL", { updateHash: false });
      render(false);
    },
    render() { renderHistory(); },
    records() { return JSON.stringify(state.snapshots); },
    chartInput() { return JSON.stringify(monthlyTestChartCalls.at(-1)); }
  };
`);

const api = window.monthlyHistoryTest;
const $ = (selector, root = document) => root.querySelector(selector);
const groups = () => [...document.querySelectorAll("#historyRows details.history-month[data-history-month]")];
const getGroup = (month) => groups().find((group) => group.dataset.historyMonth === month);
const rowButtons = (group) => [...group.querySelectorAll("[data-history-delete]")];
const field = (group, name) => group.querySelector(`.history-month-${name}`).textContent.trim();
const stored = () => JSON.parse(api.records());
const chartIds = () => JSON.parse(api.chartInput());
const pause = () => new Promise((resolve) => window.setTimeout(resolve, 5));
async function waitFor(predicate, message) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await pause();
  }
  assert.fail(message);
}
async function expand(month, expectedRows) {
  const group = getGroup(month);
  $("summary", group).click();
  await waitFor(() => {
    const current = getGroup(month);
    return current?.open && rowButtons(current).length === expectedRows;
  }, `${month} details did not display expected rows`);
}
async function collapse(month) {
  $("summary", getGroup(month)).click();
  await waitFor(() => {
    const current = getGroup(month);
    return !current.open && rowButtons(current).length === 0;
  }, `${month} details were not removed when collapsed`);
}
function changeRange(value) {
  const select = $("#historyRange");
  select.value = value;
  select.dispatchEvent(new window.Event("change", { bubbles: true }));
}

await waitFor(() => api.ready(), "App did not initialize");
const snapshot = (id, createdAt, total, extra = {}) => ({
  id, createdAt, total, source: "QUICK_SNAPSHOT", note: id, ...extra
});
const fixtures = [
  snapshot("old-year", "2025-12-20T08:00:00Z", 500),
  snapshot("sept-first", "2026-09-01T08:00:00Z", 1000),
  snapshot("sept-single", "2026-09-15T08:00:00Z", 900),
  snapshot("oct-zero", "2026-10-01T08:00:00Z", 0),
  snapshot("oct-last", "2026-10-31T14:59:59.999Z", 1200),
  // Exactly midnight in Seoul, still October in UTC.
  snapshot("nov-kst-first", "2026-10-31T15:00:00Z", 1000),
  ...Array.from({ length: 29 }, (_, i) => {
    const day = String(i + 2).padStart(2, "0");
    const restored = day === "10";
    return snapshot(restored ? "daily-close-2026-11-10" : `nov-${day}`,
      restored ? "2026-11-10T14:59:59.999Z" : `2026-11-${day}T08:00:00Z`,
      i === 28 ? 3000 : 1100 + i * 50,
      restored ? { qualityIssues: ["원장 기준일 이전 · 직전 저장 보유내역 기준"] } : {});
  }),
  snapshot("nov-same-day-1", "2026-11-15T10:00:00Z", 1900),
  snapshot("nov-same-day-2", "2026-11-15T11:00:00Z", 1950),
  snapshot("dec-single", "2026-12-06T08:00:00Z", 2900)
];
api.seed([...fixtures].reverse());
const original = stored();
const daily = original.filter((item) => !["nov-15", "nov-same-day-1"].includes(item.id));

assert.equal($("#historyRows").tagName, "DIV");
assert.deepEqual(groups().map((group) => group.dataset.historyMonth), ["2026-12", "2026-11", "2026-10", "2026-09", "2025-12"]);
assert.deepEqual(groups().filter((group) => group.open).map((group) => group.dataset.historyMonth), ["2026-12"]);
assert.equal(rowButtons(getGroup("2026-12")).length, 1);
assert.ok($("table > caption.sr-only", getGroup("2026-12")));
assert.ok([...getGroup("2026-12").querySelectorAll("thead th")].every((th) => th.getAttribute("scope") === "col"));
assert.equal(rowButtons(getGroup("2026-11")).length, 0);
assert.equal(rowButtons(getGroup("2026-10")).length, 0);
assert.match(field(getGroup("2026-12"), "value"), /₩2,900/);
assert.match(field(getGroup("2026-12"), "change"), /—/);
assert.match(field(getGroup("2026-11"), "value"), /₩3,000/);
assert.match(field(getGroup("2026-11"), "change"), /\+₩2,000/);
assert.match(field(getGroup("2026-11"), "change"), /200\.00%/);
assert.match(field(getGroup("2026-11"), "count"), /30\s*일/);
assert.doesNotMatch(field(getGroup("2026-11"), "count"), /32\s*(?:회|건)/);
assert.match(field(getGroup("2026-10"), "change"), /\+₩1,200/);
assert.doesNotMatch(field(getGroup("2026-10"), "change"), /\d+\.\d+%/);
assert.match(field(getGroup("2026-10"), "change"), /—|계산 불가/);
assert.match(field(getGroup("2026-09"), "change"), /-₩100/);
assert.match(field(getGroup("2026-09"), "change"), /-10\.00%/);
assert.match(field(getGroup("2025-12"), "change"), /—/);
assert.deepEqual(chartIds(), daily.map((record) => record.id));
assert.match($("#historySummary").textContent, new RegExp(`${daily.length}회`));

await collapse("2026-12");
await expand("2026-11", 15);
assert.deepEqual(rowButtons(getGroup("2026-11")).slice(0, 2).map((button) => button.dataset.historyDelete), ["nov-30", "nov-29"]);
const openedTable = $(".history-table", getGroup("2026-11"));
openedTable.scrollLeft = 24;
$(".history-month-more", getGroup("2026-11")).click();
await waitFor(() => rowButtons(getGroup("2026-11")).length === 30, "Next 15 history rows were not loaded");
assert.equal($(".history-table", getGroup("2026-11")), openedTable, "Loading more must retain the scroll container");
assert.equal(openedTable.scrollLeft, 24);
assert.deepEqual(rowButtons(getGroup("2026-11")).map((button) => button.dataset.historyDelete)
  .filter((id) => id.startsWith("nov-same-day") || id === "nov-15"), ["nov-same-day-2"]);
assert.equal(rowButtons(getGroup("2026-11")).at(-1).dataset.historyDelete, "nov-kst-first");
assert.match(rowButtons(getGroup("2026-11")).at(-1).closest("tr").querySelector(".history-when").textContent, /2026\. 11\. 1\./);
assert.equal($(".history-month-more", getGroup("2026-11")), null);
assert.match(getGroup("2026-11").textContent, /과거 종가 복원/);
assert.match(getGroup("2026-11").textContent, /원장 기준일 이전/);
api.render();
assert.deepEqual(groups().filter((group) => group.open).map((group) => group.dataset.historyMonth), ["2026-11"]);
assert.equal(rowButtons(getGroup("2026-11")).length, 30, "Expanded row limit survives same-scope render");
await collapse("2026-11");
await expand("2026-11", 30);
await expand("2026-10", 2);
assert.equal(rowButtons(getGroup("2026-10"))[0].dataset.historyDelete, "oct-last");
await collapse("2026-10");
assert.equal(rowButtons(getGroup("2026-10")).length, 0);
assert.deepEqual(stored(), original, "Grouping, expanding, paginating, rendering and collapsing must not mutate history");

changeRange("30D");
assert.deepEqual(groups().map((group) => group.dataset.historyMonth), ["2026-12", "2026-11"]);
assert.deepEqual(groups().filter((group) => group.open).map((group) => group.dataset.historyMonth), ["2026-12"]);
assert.equal(rowButtons(getGroup("2026-11")).length, 0);
const expectedFiltered = daily.filter((record) => record.createdAt >= "2026-11-07T00:00:00.000Z");
assert.deepEqual(chartIds(), expectedFiltered.map((record) => record.id), "Period filter must be applied before monthly grouping and charting");
assert.match($("#historySummary").textContent, new RegExp(`${expectedFiltered.length}회`));
const novFiltered = expectedFiltered.filter((record) => record.id !== "dec-single");
assert.match(field(getGroup("2026-11"), "count"), new RegExp(`${novFiltered.length}\\s*일`));
assert.match(field(getGroup("2026-11"), "change"), /\+₩1,650/);
assert.match(field(getGroup("2026-11"), "change"), /122\.22%/, "Partial month uses selected-period first point");
await expand("2026-11", 15);
assert.ok($(".history-month-more", getGroup("2026-11")));

changeRange("YTD");
assert.deepEqual(groups().map((group) => group.dataset.historyMonth), ["2026-12", "2026-11", "2026-10", "2026-09"]);
assert.deepEqual(groups().filter((group) => group.open).map((group) => group.dataset.historyMonth), ["2026-12"]);
assert.deepEqual(chartIds(), daily.filter((record) => record.id !== "old-year").map((record) => record.id));
changeRange("ALL");
assert.deepEqual(groups().filter((group) => group.open).map((group) => group.dataset.historyMonth), ["2026-12"]);
await expand("2026-11", 15);
const deleteId = rowButtons(getGroup("2026-11"))[0].dataset.historyDelete;
rowButtons(getGroup("2026-11"))[0].click();
await waitFor(() => !stored().some((record) => record.id === deleteId) && Boolean($("#appNotice button")), "Individual record deletion failed");
assert.deepEqual(stored(), original.filter((record) => record.id !== deleteId));
assert.equal(getGroup("2026-11").open, true);
assert.equal(rowButtons(getGroup("2026-11")).length, 15);
$("#appNotice button").click();
await waitFor(() => $("#appNotice").hidden && stored().length === original.length, "Individual record deletion undo failed");
assert.deepEqual(stored(), original);
assert.equal(getGroup("2026-11").open, true);
assert.ok(rowButtons(getGroup("2026-11")).some((button) => button.dataset.historyDelete === deleteId));
assert.deepEqual(alerts, []);

api.seed([fixtures[0]]);
const oldOnly = stored();
changeRange("30D");
assert.equal(groups().length, 0);
assert.equal($("#historyRows").hidden, true);
assert.equal($("#historyChart").hidden, true);
assert.equal($("#historyChartEmpty").hidden, false);
assert.match($("#historySummary").textContent, /선택 기간에 기록이 없습니다/);
assert.deepEqual(stored(), oldOnly, "An empty selected period is not an empty saved history");
changeRange("ALL");
assert.deepEqual(groups().map((group) => group.dataset.historyMonth), ["2025-12"]);
assert.equal(getGroup("2025-12").open, true);

api.seed([
  snapshot("before-kst-cutoff", "2026-11-06T14:59:59.999Z", 1000),
  snapshot("at-kst-cutoff", "2026-11-06T15:00:00.000Z", 1200),
  snapshot("after-kst-cutoff", "2026-11-07T08:00:00.000Z", 1300)
]);
changeRange("30D");
assert.deepEqual(chartIds(), ["after-kst-cutoff"]);
assert.deepEqual(groups().map((group) => group.dataset.historyMonth), ["2026-11"]);
assert.match(field(getGroup("2026-11"), "change"), /—/);
assert.match(getGroup("2026-11").textContent, /2026\. 11\. 7\./);
assert.equal(stored().length, 3);

window.close();
console.log("Monthly history groups, KST dates, lazy rows, period filters, and deletion/undo passed.");
