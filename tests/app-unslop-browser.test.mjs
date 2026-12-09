// Isolated visual/interaction regression for the AssetTrail design pass.
// Run from the repository root: node tests/app-unslop-browser.test.mjs
// No production API, account, price file, or saved browser profile is used.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const root = process.cwd();
const evidenceDir = process.env.EVIDENCE_DIR || "/tmp/assettrail-unslop-ui";
const storageKey = "finance-ledger-retirement-v1";
const fixedNow = "2026-12-07T02:24:00.000Z";
const widths = [1440, 1280, 390, 430];
const views = ["DASHBOARD", "ASSETS", "JOURNAL", "GOALS", "SETTINGS"];
const won = new Intl.NumberFormat("ko-KR", { style: "currency", currency: "KRW" });
const total = 155_924_000;

// Realistic but entirely fictional account names, transactions and NAVs.
const seeded = {
  schemaVersion: 4,
  assets: [
    { id: "krx-stock", type: "KRX", name: "삼성전자", ticker: "005930", account: "장기투자 일반계좌", quantity: 1200, averagePrice: 68_200 },
    { id: "krx-etf", type: "KRX", name: "KODEX 200", ticker: "069500", account: "월별 적립식 ISA", quantity: 360, averagePrice: 18_750 },
    { id: "us-etf", type: "US", name: "Vanguard S&P 500 ETF", ticker: "VOO", account: "해외주식 장기투자", quantity: 60, averagePrice: 489.15 },
    { id: "cash", type: "CASH", name: "예수금", account: "장기투자 일반계좌", amount: 9_800_000 }
  ],
  snapshots: [
    { id: "visit-1", createdAt: "2026-11-02T06:00:00Z", total: 144_320_000, note: "11월 시작" },
    { id: "visit-2", createdAt: "2026-11-19T06:00:00Z", total: 148_322_600, note: "정기 확인" },
    { id: "visit-3", createdAt: "2026-12-01T06:00:00Z", total: 151_420_000, note: "월초 확인" },
    { id: "visit-4", createdAt: "2026-12-04T06:00:00Z", total, note: "월말 점검 전 기록" }
  ],
  realizedTrades: [
    { id: "sale-win", type: "KRX", name: "삼성전자", ticker: "005930", assetId: "krx-stock", soldAt: "2026-10-23", account: "장기투자 일반계좌", quantity: 100, averagePrice: 64_000, sellPrice: 76_000, fees: 4_000, tax: 12_000 },
    { id: "sale-loss", type: "US", name: "Vanguard S&P 500 ETF", ticker: "VOO", assetId: "us-etf", soldAt: "2026-11-12", account: "해외주식 장기투자", quantity: 10, averagePrice: 530, sellPrice: 512, fxRate: 1360, fees: 1_200 },
    { id: "sale-flat", type: "KRX", name: "KODEX 200", ticker: "069500", assetId: "krx-etf", soldAt: "2026-12-02", account: "월별 적립식 ISA", quantity: 10, averagePrice: 20_000, sellPrice: 20_000 }
  ],
  tradeJournalEntries: [{ id: "review-1", assetId: "krx-etf", name: "KODEX 200", ticker: "069500", type: "KRX", action: "BUY", date: "2026-11-19", reason: "목표 비중에 맞춰 분할 매수", account: "월별 적립식 ISA", status: "OPEN" }],
  retirement: { currentAge: 36, retireAge: 60, lifeAge: 92, currentInvestable: total, monthlyInvest: 1_200_000, monthlySpend: 3_200_000, inflationRate: 2, postReturnRate: 3.5 },
  meta: { lastSavedAt: "2026-10-01T00:00:00Z" }
};

// A denser history fixture spans a Korean calendar-month boundary, two
// months with >15 observations, repeated intraday saves and restored closes.
const monthlyHistory = {
  ...seeded,
  snapshots: [
    { id: "oct-single", createdAt: "2026-10-22T03:00:00Z", total: 140_000_000, source: "QUICK_SNAPSHOT" },
    ...Array.from({ length: 16 }, (_, index) => ({
      id: `nov-${index + 1}`, createdAt: new Date(Date.UTC(2026, 10, index + 1, 2)).toISOString(),
      total: 145_000_000 - index * 200_000, source: "QUICK_SNAPSHOT", note: "11월 기록"
    })),
    ...Array.from({ length: 17 }, (_, index) => {
      const day = Math.floor(index / 3) + 1;
      const restored = index === 11;
      return {
        id: restored ? "daily-close-2026-12-04" : `dec-${index + 1}`,
        // The first Dec observation is Nov 30 in UTC, but Dec 1 in KST.
        createdAt: restored ? "2026-12-04T14:59:59.999Z" : new Date(Date.UTC(2026, 11, day, [0, 8, 16][index % 3] - 9, 30)).toISOString(),
        total: 150_000_000 + index * 400_000,
        source: index === 16 ? "MONTHLY_REVIEW" : "QUICK_SNAPSHOT",
        note: index === 16 ? "12월 월간 점검" : "12월 기록"
      };
    })
  ]
};

const sessions = [
  { date: "2026-11-02", stock: 72_500, etf: 19_500, voo: 500, fx: 1350, index: 2800 },
  { date: "2026-11-30", stock: 76_900, etf: 20_000, voo: 512, fx: 1360, index: 2890 },
  { date: "2026-12-04", stock: 80_000, etf: 20_500, voo: 520, fx: 1370, index: 2940 }
];

function pricesFor(mark, { missing = false } = {}) {
  const { date, stock, etf, voo, fx, index } = mark;
  return {
    generatedAt: fixedNow,
    methodology: { priceBasis: "unadjusted_close", distributionTreatment: "excluded", valuationTiming: "LATEST_COMPLETED_SESSION" },
    finalCloseCertificate: {
      status: "FINAL_CLOSE", checkedAt: fixedNow, validUntil: "2026-12-08T00:00:00Z",
      marketSessions: { KRX: date, US: date, FX: date }
    },
    fx: { USDKRW: { rate: fx, date, source: "fixture", sessionStatus: "FINAL_CLOSE" } },
    prices: {
      KRX: { "005930": { close: stock, name: "삼성전자", date, sessionStatus: "FINAL_CLOSE" }, "069500": { close: etf, name: "KODEX 200", date, sessionStatus: "FINAL_CLOSE" } },
      US: missing ? {} : { VOO: { close: voo, name: "Vanguard S&P 500 ETF", date, sessionStatus: "FINAL_CLOSE" } }
    },
    benchmarks: { KOSPI: { level: index, date, quoteCurrency: "KRW", totalReturn: false, source: "fixture", priceBasis: "price_index_level", distributionTreatment: "excluded", levelUnit: "index_points" } },
    errors: []
  };
}

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    if (pathname === "/firebase-config.js") {
      res.setHeader("content-type", mime[".js"]);
      return res.end("window.firebaseConfig = {};");
    }
    // Static root files and the pinned font only; never serve local files outside the test app.
    const filename = pathname === "/" ? "index.html" : pathname.slice(1);
    if (!/^[a-z][a-z0-9-]*\.(?:html|js|css|svg|json)$/i.test(filename) &&
        filename !== "assets/pretendard-v1.3.9/PretendardVariable.woff2") throw new Error("Unsupported test path");
    res.setHeader("content-type", mime[path.extname(filename)]);
    res.end(await readFile(path.join(root, filename)));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
await mkdir(evidenceDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });

async function newFixtureContext(state, { missing = false, mockAuth = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "Asia/Seoul", reducedMotion: "reduce" });
  let priceStep = sessions.length - 1;
  const external = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.href); return route.abort(); }
    if (url.pathname === "/prices.json") return route.fulfill({ json: pricesFor(sessions[priceStep], { missing }) });
    if (mockAuth && url.pathname === "/firebase-config.js") return route.fulfill({ contentType: mime[".js"], body: `
      window.firebaseConfig = { apiKey: 'test-only', authDomain: 'test.invalid', projectId: 'assettrail-visual-test', appId: 'test-only' };
      window.assetTrailFirebaseModules = {
        app: { initializeApp: () => ({}) },
        auth: {
          getAuth: () => ({}), GoogleAuthProvider: class {}, getRedirectResult: async () => null,
          onAuthStateChanged: (_auth, cb) => queueMicrotask(() => cb(null)),
          signInWithPopup: async () => ({ user: { uid: 'fixture', email: 'test-long-investment-account-name@example.invalid' } }),
          signOut: async () => {}
        },
        firestore: {
          getFirestore: () => ({}), doc: (_db, ...parts) => ({ path: parts.join('/') }),
          getDoc: async () => {
            if (window.__fixtureSyncError) throw new Error('Expected isolated sync error');
            return { exists: () => false };
          }, setDoc: async () => { throw new Error('Unexpected synthetic account write'); }
        },
        functions: {}
      };
    ` });
    return route.continue();
  });
  await context.addInitScript(({ state, fixedNow, storageKey }) => {
    const RealDate = Date;
    window.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [fixedNow])); }
      static now() { return new RealDate(fixedNow).getTime(); }
    };
    if (state && !localStorage.getItem(storageKey)) localStorage.setItem(storageKey, JSON.stringify(state));
  }, { state, fixedNow, storageKey });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", async (dialog) => { errors.push(`Unexpected dialog: ${dialog.message()}`); await dialog.dismiss(); });
  return { context, page, errors, external, setPriceStep(value) { priceStep = value; } };
}

async function waitForPrices(page) {
  await page.waitForFunction(() => /^가격\s+\d/.test(document.querySelector("#priceStatus")?.textContent || "") || /가격 완료/.test(document.querySelector("#priceStatus")?.textContent || ""));
}

async function waitForObservationCount(page, count) {
  await page.waitForFunction(({ key, count }) => {
    const state = JSON.parse(localStorage.getItem(key) || "{}");
    return (state.historyMeta?.performanceCount ?? state.performanceObservations?.length ?? 0) >= count;
  }, { key: storageKey, count });
}

async function assertPageLayout(page, width, label, { onTop = true } = {}) {
  const layout = await page.evaluate(() => {
    const h = document.querySelector("#pageTitle").getBoundingClientRect();
    const first = document.querySelector("[data-app-section]:not([hidden])").getBoundingClientRect();
    const nav = document.querySelector(".app-nav").getBoundingClientRect();
    return { viewport: innerWidth, height: innerHeight, document: document.documentElement.scrollWidth, heading: { top: h.top, bottom: h.bottom }, sectionTop: first.top, nav: { top: nav.top, bottom: nav.bottom } };
  });
  assert.ok(layout.document <= layout.viewport + 1, `${label}: horizontal page overflow ${layout.document} > ${layout.viewport}`);
  if (onTop) {
    assert.ok(layout.heading.top >= -1 && layout.heading.bottom <= layout.height, `${label}: route heading outside viewport ${JSON.stringify(layout.heading)}`);
    if (width >= 1280) assert.ok(layout.sectionTop <= 200, `${label}: content begins at ${layout.sectionTop}px, expected ≤200px`);
  }
  assert.ok(layout.nav.top >= -1 && layout.nav.bottom <= layout.height + 1, `${label}: navigation outside viewport`);
}

async function navigate(page, view, width, label) {
  const button = page.locator(`[data-nav-view="${view}"]`);
  await button.click();
  await page.waitForFunction((v) => location.hash === `#${v.toLowerCase()}` && document.querySelector(`[data-nav-view="${v}"]`)?.getAttribute("aria-current") === "page", view);
  await page.locator(`[data-app-section="${view}"]`).first().waitFor({ state: "visible" });
  assert.equal(await page.locator("#pageTitle").evaluate((title) => document.activeElement === title), true, `${label}: clicked navigation must move focus to the page title`);
  await assertPageLayout(page, width, label);
}

async function assertTouchSize(page, selectors, label) {
  const undersized = await page.evaluate((selectors) => [...document.querySelectorAll(selectors.join(","))]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden")
    .map((el) => ({ name: el.id || el.dataset.navView || el.textContent.trim(), height: el.getBoundingClientRect().height, width: el.getBoundingClientRect().width }))
    .filter((el) => el.height < 43.5 || el.width < 43.5), selectors);
  assert.deepEqual(undersized, [], `${label}: important mobile controls must be at least 44×44px`);
}

async function assertContrast(page) {
  // Resolve variables through computed CSS, rather than copying token literals.
  const pairs = await page.evaluate(() => {
    const probe = document.createElement("span");
    document.body.append(probe);
    const luminance = (token) => {
      probe.style.color = `var(${token})`;
      const channels = getComputedStyle(probe).color.match(/\d+(?:\.\d+)?/g).slice(0, 3).map((part) => {
        const number = Number(part) / 255;
        return number <= 0.04045 ? number / 12.92 : ((number + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const text = ["--text-strong", "--text-body", "--text-muted"];
    const surfaces = ["--bg", "--surface", "--surface-2", "--surface-3"];
    const pairs = text.flatMap((foreground) => surfaces.map((background) => [foreground, background]));
    pairs.push(["--text-on-brand", "--brand"]);
    const ratios = pairs.map(([foreground, background]) => {
      const a = luminance(foreground);
      const b = luminance(background);
      return { foreground, background, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
    probe.remove();
    return ratios;
  });
  for (const pair of pairs) assert.ok(pair.ratio >= 4.5, `${pair.foreground} on ${pair.background}: ${pair.ratio.toFixed(2)}:1 fails AA`);
}

async function assertLongStatusWrap(page, label) {
  const clipped = await page.evaluate(() => {
    const detail = document.querySelector("#syncDetail");
    const previous = { text: detail.textContent, hidden: detail.hidden };
    detail.hidden = false;
    detail.textContent = "test-long-investment-account-name@example.invalid · 서로 다른 기기에서 수정된 기록을 검증하고 있어요. 확인한 뒤 동기화 방향을 선택하세요.";
    const rect = detail.getBoundingClientRect();
    const result = detail.scrollWidth > detail.clientWidth + 1 || detail.scrollHeight > detail.clientHeight + 1
      || rect.right > innerWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1;
    detail.textContent = previous.text;
    detail.hidden = previous.hidden;
    return result;
  });
  assert.equal(clipped, false, `${label}: long sync status text must wrap without clipping or page overflow`);
}

async function capture(page, label) {
  await page.screenshot({ path: path.join(evidenceDir, `${label}.png`), fullPage: true, animations: "disabled" });
}

async function assertStickyNav(page, width, label) {
  const { scrollHeight, navDocumentTop } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    navDocumentTop: document.querySelector(".app-nav").getBoundingClientRect().top + scrollY
  }));
  if (scrollHeight <= 900) return;
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await assertPageLayout(page, width, `${label} (scrolled)`, { onTop: false });
  const box = await page.locator(".app-nav").boundingBox();
  if (width <= 430) assert.ok(box.y + box.height >= 899, `${label}: mobile nav is not fixed to bottom`);
  // A page shorter than one header's scroll distance cannot reach the sticky
  // threshold; the in-viewport assertion above still applies in that case.
  else if (scrollHeight - 900 >= navDocumentTop) assert.ok(box.y <= 24, `${label}: desktop nav is not sticky at top`);
  await page.evaluate(() => scrollTo(0, 0));
}

function historyMonth(page, key) {
  return page.locator(`.history-month[data-history-month="${key}"]`);
}

async function assertOpenMonth(page, key, count) {
  const month = historyMonth(page, key);
  await month.locator("summary").waitFor({ state: "visible" });
  await page.waitForFunction(({ key, count }) => {
    const details = document.querySelector(`.history-month[data-history-month="${key}"]`);
    return details?.open && details.querySelectorAll("[data-history-delete]").length === count;
  }, { key, count });
  return month;
}

async function assertClosedMonth(page, key) {
  const month = historyMonth(page, key);
  assert.equal(await month.evaluate((details) => details instanceof HTMLDetailsElement && details.open), false, `${key}: expected a collapsed month`);
  assert.equal(await month.locator("[data-history-delete]").count(), 0, `${key}: collapsed month must not create record rows`);
  return month;
}

async function assertMonthSummary(month, value, change, count) {
  assert.ok((await month.locator(".history-month-value").innerText()).includes(value.toLocaleString("en-US")));
  assert.match(await month.locator(".history-month-change").innerText(), change);
  assert.match(await month.locator(".history-month-count").innerText(), count);
}

async function historyChartDigest(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const data = await page.locator("#historyChart").evaluate((canvas) => canvas.toDataURL());
  return createHash("sha256").update(data).digest("hex");
}

async function assertBasicMonthlyGroups(page) {
  assert.deepEqual(await page.locator(".history-month").evaluateAll((months) => months.map((month) => month.dataset.historyMonth)), ["2026-12", "2026-11"]);
  const latest = await assertOpenMonth(page, "2026-12", 2);
  const older = await assertClosedMonth(page, "2026-11");
  await assertMonthSummary(latest, total, /\+[^\d]*4,504,000[\s\S]*2\.97%/, /2[일회]/);
  await assertMonthSummary(older, 148_322_600, /\+[^\d]*4,002,600[\s\S]*2\.77%/, /2[일회]/);
}

try {
  for (const [mode, state] of [["empty", null], ["populated", seeded]]) {
    const fixture = await newFixtureContext(state);
    const { page, context, errors, external } = fixture;
    try {
      if (state) {
        // Exercise the real automatic valuation pipeline, not fabricated internal
        // performance marks. Three price sessions produce verified TWR points.
        for (let i = 0; i < sessions.length; i++) {
          fixture.setPriceStep(i);
          if (i === 0) await page.goto(origin);
          else await page.reload();
          await waitForPrices(page);
          await waitForObservationCount(page, i + 1);
        }
      } else {
        await page.goto(origin);
        await waitForPrices(page);
      }
      await assertContrast(page);

      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await assertLongStatusWrap(page, `${mode}-${width}`);
        for (const view of views) {
          const label = `${mode}-${width}-${view.toLowerCase()}`;
          await navigate(page, view, width, label);
          if (width <= 430) await assertTouchSize(page, [".app-nav-item", "#settingsBtn", "#dashboardAssetBtn", "#dashboardSnapshotBtn", "#toggleAssetFormBtn", "#snapshotBtn", ".record-tab", "#toggleJournalFormBtn", "#syncAssetsBtn", "#currentInvestable", "#settingsBrokerCsvImportBtn"], label);

          if (view === "DASHBOARD") {
            assert.equal(await page.locator("#totalAsset").innerText(), won.format(state ? total : 0));
            assert.equal(await page.locator("#heroSparkline").isVisible(), Boolean(state));
            assert.equal(await page.locator("#heroSparklineEmpty").isVisible(), !state);
            assert.match(await page.locator("#lastDeltaRate").innerText(), state ? /^0(?:\.00)?%$/ : /비교 기록 없음/);
          } else if (view === "ASSETS") {
            if (state) assert.match(await page.locator(width <= 430 ? "#assetCards" : "#assetRows").innerText(), /삼성전자[\s\S]*96,000,000/);
            else assert.match(await page.locator(width <= 430 ? "#assetCards" : "#assetRows").innerText(), /등록된 자산|첫 자산/);
            await page.locator("#toggleAssetFormBtn").click();
            await page.locator("#assetForm").waitFor({ state: "visible" });
            if (width <= 430) await assertTouchSize(page, ["#assetName", "#assetCategory", "#saveAssetBtn", "#cancelEditBtn"], `${label}-form`);
            await page.locator("#cancelEditBtn").click();
            await page.locator("#assetForm").waitFor({ state: "hidden" });
            await page.evaluate(() => scrollTo(0, 0));
          } else if (view === "JOURNAL") {
            for (const type of ["JOURNAL", "REALIZED", "LEDGER", "PERFORMANCE"]) {
              await page.locator(`[data-investment-tab="${type}"]`).click();
              await page.locator(`[data-investment-panel="${type}"]`).waitFor({ state: "visible" });
              assert.equal(await page.locator(`[data-investment-tab="${type}"]`).getAttribute("aria-selected"), "true");
              await assertPageLayout(page, width, `${label}-${type}`, { onTop: false });
              if (type === "REALIZED") {
                const chart = page.locator("#realizedChart");
                const name = await chart.getAttribute("aria-label");
                if (state) {
                  assert.match(name, /10월.*11월.*12월/);
                  const heights = await chart.locator(".realized-bar.neutral").evaluateAll((bars) => bars.map((bar) => bar.getBoundingClientRect().height));
                  assert.ok(heights.length && heights.every((height) => height < 1), `${label}: zero-value months must not display fake gains`);
                } else assert.match(name, /기록 없음/);
              } else if (type === "PERFORMANCE") {
                await page.locator("#performanceRange").selectOption("ALL");
                const chart = page.locator("#performanceChartSection");
                assert.equal(await chart.isVisible(), Boolean(state), `${label}: performance chart readiness — ${await page.locator("#performanceCoverage").innerText()}`);
                if (state) {
                  await page.locator("#performanceBenchmark").selectOption("KOSPI");
                  assert.match(await page.locator("#performanceTwr").innerText(), /\d+(?:\.\d+)?%/);
                  assert.match(await page.locator("#performanceChartDescription").textContent(), /누적 성과/);
                  await page.waitForFunction(() => {
                    const canvas = document.querySelector("#performanceChart");
                    return canvas.clientWidth > 0 && Math.abs(canvas.width / devicePixelRatio - canvas.clientWidth) <= 2;
                  });
                }
              }
              await page.evaluate(() => scrollTo(0, 0));
              await capture(page, `${label}-${type.toLowerCase()}`);
            }
            assert.equal(await page.locator("#historyChart").isVisible(), Boolean(state));
            assert.equal(await page.locator("#historyChartEmpty").isVisible(), !state);
            if (state) await assertBasicMonthlyGroups(page);
            else assert.equal(await page.locator(".history-month").count(), 0);
            await page.locator("#investmentJournalTab").click();
            await page.evaluate(() => scrollTo(0, 0));
          } else if (view === "GOALS") {
            const labelText = await page.locator("#retirementProgressLabel").innerText();
            if (state) assert.match(labelText, /^[1-9]\d*%$/);
            else {
              assert.match(labelText, /0%|계산 대기/);
              assert.equal(await page.locator("#retirementProgressBar").evaluate((bar) => bar.getBoundingClientRect().width), 0, `${label}: true zero must not render as progress`);
            }
          } else if (view === "SETTINGS") {
            assert.match(await page.locator("#syncStatus").innerText(), /기기.*저장/);
            const csvButton = page.locator("#settingsBrokerCsvImportBtn");
            await csvButton.click();
            assert.ok(await page.locator("#brokerCsvImportDialog").isVisible());
            await page.keyboard.press("Escape");
            await page.locator("#brokerCsvImportDialog").waitFor({ state: "hidden" });
            assert.equal(await csvButton.evaluate((button) => document.activeElement === button), true, `${label}: modal must restore focus`);
            await page.evaluate(() => scrollTo(0, 0));
          }

          await assertPageLayout(page, width, `${label}-final`);
          await capture(page, label);
          await assertStickyNav(page, width, label);
        }

        // Arrow-key roving focus updates selected view without hiding the heading.
        await navigate(page, "DASHBOARD", width, `${mode}-${width}-keyboard`);
        await page.locator('[data-nav-view="DASHBOARD"]').focus();
        await page.keyboard.press("ArrowRight");
        const next = page.locator('[data-nav-view="ASSETS"]');
        assert.equal(await next.getAttribute("aria-current"), "page");
        assert.equal(await next.evaluate((button) => document.activeElement === button && button.matches(":focus-visible")), true);
        await assertPageLayout(page, width, `${mode}-${width}-keyboard-next`);
        await page.goBack();
        await page.waitForURL("**/#dashboard");
        await page.locator('[data-app-section="DASHBOARD"]').first().waitFor({ state: "visible" });
        console.log(`${mode} visual regression ${width}px passed`);
      }

      assert.deepEqual(errors, [], `${mode}: page JavaScript errors`);
      assert.ok(external.every((url) => !/firebase|firestore|googleapis|gstatic/i.test(new URL(url).hostname)), `${mode}: production auth/data request attempted`);
    } finally { await context.close(); }
  }

  // Monthly disclosure is a presentation-only view over the same history.
  // The full-range chart and statistics remain independent of expansion and
  // batching, while closed months do not mount any individual record rows.
  const monthly = await newFixtureContext(monthlyHistory);
  try {
    for (const width of [1440, 390]) {
      const { page } = monthly;
      await page.setViewportSize({ width, height: 900 });
      // Reload between widths to verify the default month on a fresh render.
      if (width === 1440) await page.goto(origin);
      else await page.reload();
      await waitForPrices(page);
      await navigate(page, "JOURNAL", width, `monthly-history-${width}`);
      assert.deepEqual(await page.locator(".history-month").evaluateAll((months) => months.map((month) => month.dataset.historyMonth)), ["2026-12", "2026-11", "2026-10"]);

      const latest = await assertOpenMonth(page, "2026-12", 15);
      const older = await assertClosedMonth(page, "2026-11");
      const single = await assertClosedMonth(page, "2026-10");
      await assertMonthSummary(latest, 156_400_000, /\+[^\d]*6,400,000[\s\S]*4\.27%/, /6일[\s\S]*17회/);
      await assertMonthSummary(older, 142_000_000, /[-−][^\d]*3,000,000[\s\S]*2\.07%/, /16[일회]/);
      await assertMonthSummary(single, 140_000_000, /—/, /1[일회]/);
      assert.match(await page.locator("#historySummary").innerText(), /34회/);

      // Latest-first rows distinguish automatic valuation restores, manually
      // saved timestamps, and monthly review records, without creating extra
      // chart points when the visible page size changes.
      const ids = await latest.locator("[data-history-delete]").evaluateAll((items) => items.map((item) => item.dataset.historyDelete));
      assert.equal(ids[0], "dec-17");
      assert.ok(!ids.includes("dec-1"), "first page must be capped to 15 newest observations");
      assert.match(await latest.locator("tbody").innerText(), /월간 점검/);
      assert.match(await latest.locator("tbody").innerText(), /직접 저장/);
      assert.match(await latest.locator("tbody").innerText(), /과거 종가 복원/);
      if (width <= 430) await assertTouchSize(page, [".history-month > summary", ".history-month [data-history-delete]"], `monthly-history-${width}`);

      // Capture screenshots before taking a canvas baseline: Chromium can
      // emit resize events for full-page screenshots, which redraw the chart.
      await capture(page, `monthly-history-default-${width}`);
      const chartBefore = await historyChartDigest(page);
      const chartDescriptionBefore = await page.locator("#historyChartDescription").textContent();
      const summaryBefore = await page.locator("#historySummary").innerText();

      await latest.locator('[data-history-more="2026-12"]').click();
      await assertOpenMonth(page, "2026-12", 17);
      assert.equal(await latest.locator("[data-history-delete]").last().getAttribute("data-history-delete"), "dec-1", "the first KST December record must not move into November");
      assert.match(await latest.locator("tbody").innerText(), /12\.\s*1\./);
      assert.equal(await latest.locator('[data-history-more="2026-12"]').isVisible(), false);

      // Native summary is keyboard operable; expansion of an older month is
      // lazy and collapsed rows are removed instead of merely hidden.
      const olderSummary = older.locator("summary");
      const markerBefore = await olderSummary.evaluate((element) => getComputedStyle(element, "::after").transform);
      await olderSummary.focus();
      await page.keyboard.press("Space");
      await assertOpenMonth(page, "2026-11", 15);
      assert.equal(await olderSummary.evaluate((summary) => document.activeElement === summary), true);
      assert.notEqual(await olderSummary.evaluate((element) => getComputedStyle(element, "::after").transform), markerBefore, "disclosure marker must reflect the expanded state");
      assert.equal(await historyChartDigest(page), chartBefore, "monthly expansion must not change history chart");
      assert.equal(await page.locator("#historyChartDescription").textContent(), chartDescriptionBefore);
      await capture(page, `monthly-history-expanded-${width}`);
      const expandedChart = await historyChartDigest(page);
      await page.keyboard.press("Space");
      await page.waitForFunction(() => !document.querySelector('[data-history-month="2026-11"]').open && !document.querySelector('[data-history-month="2026-11"]').querySelector("[data-history-delete]"));
      await assertClosedMonth(page, "2026-11");

      assert.equal(await historyChartDigest(page), expandedChart, "monthly collapse must not change history chart");
      assert.equal(await page.locator("#historySummary").innerText(), summaryBefore, "monthly expansion must not change range summary");
      await assertPageLayout(page, width, `monthly-history-expanded-${width}`, { onTop: false });

      // Filter first, then recompute month summaries and counts from the chosen
      // range (November 7 through 16, plus all December observations).
      await page.locator("#historyRange").selectOption("30D");
      assert.deepEqual(await page.locator(".history-month").evaluateAll((months) => months.map((month) => month.dataset.historyMonth)), ["2026-12", "2026-11"]);
      await assertMonthSummary(historyMonth(page, "2026-11"), 142_000_000, /[-−][^\d]*1,800,000[\s\S]*1\.25%/, /10[일회]/);
      assert.match(await page.locator("#historySummary").innerText(), /27회/);
      await capture(page, `monthly-history-filtered-${width}`);
      console.log(`monthly history accordion ${width}px passed`);
    }
    assert.deepEqual(monthly.errors, [], "monthly history: browser errors");
  } finally { await monthly.context.close(); }

  // A missing quote must be a visible, explicit state, not a misleading zero.
  const warning = await newFixtureContext(seeded, { missing: true });
  try {
    await warning.page.goto(origin);
    await waitForPrices(warning.page);
    for (const width of [1440, 390]) {
      await warning.page.setViewportSize({ width, height: 900 });
      await navigate(warning.page, "ASSETS", width, `missing-price-${width}`);
      assert.match(await warning.page.locator("#priceAlert").innerText(), /가격 대기.*US:VOO/);
      await capture(warning.page, `missing-price-${width}`);
    }
    assert.deepEqual(warning.errors, []);
  } finally { await warning.context.close(); }

  // Verify the real auth UI and status wrapping against a fully in-memory SDK
  // stub. No configured Firebase project is accessed in any test context.
  const auth = await newFixtureContext(null, { mockAuth: true });
  try {
    await auth.page.goto(origin);
    await waitForPrices(auth.page);
    await auth.page.waitForFunction(() => document.querySelector("#syncStatus").textContent === "로그인 필요");
    for (const width of [1440, 390]) {
      await auth.page.setViewportSize({ width, height: 900 });
      await navigate(auth.page, "SETTINGS", width, `auth-signed-out-${width}`);
      await capture(auth.page, `auth-signed-out-${width}`);
      await auth.page.locator("#loginBtn").click();
      await auth.page.waitForFunction(() => document.querySelector("#syncStatus").textContent === "클라우드와 동기화됨");
      assert.equal(await auth.page.locator("#logoutBtn").isVisible(), true);
      assert.match(await auth.page.locator("#settingsLastSync").innerText(), /test-long-investment-account-name/);
      await assertLongStatusWrap(auth.page, `auth-signed-in-${width}`);
      await assertPageLayout(auth.page, width, `auth-signed-in-${width}`, { onTop: false });
      await capture(auth.page, `auth-signed-in-${width}`);
      await auth.page.evaluate(() => { window.__fixtureSyncError = true; });
      await auth.page.locator("#cloudSyncBtn").click();
      await auth.page.waitForFunction(() => document.querySelector("#syncStatus").textContent === "동기화 실패");
      assert.match(await auth.page.locator("#settingsCloudStatus").innerText(), /동기화 실패/);
      await assertPageLayout(auth.page, width, `auth-sync-error-${width}`, { onTop: false });
      await capture(auth.page, `auth-sync-error-${width}`);
      await auth.page.evaluate(() => { window.__fixtureSyncError = false; });
      await auth.page.locator("#logoutBtn").click();
      await auth.page.waitForFunction(() => document.querySelector("#syncStatus").textContent === "로그인 필요");
      assert.equal(await auth.page.locator("#loginBtn").isVisible(), true);
    }
    assert.deepEqual(auth.errors, [], "auth: page JavaScript errors");
    assert.ok(auth.external.every((url) => !/firebase|firestore|googleapis|gstatic/i.test(new URL(url).hostname)), "auth: attempted external Firebase access");
  } finally { await auth.context.close(); }

  console.log(`AssetTrail isolated screenshots: ${evidenceDir}`);
} finally {
  await browser.close();
  server.close();
}
