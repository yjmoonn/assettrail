const DAY_MS = 86_400_000;
const LOOKBACK_DAYS = 10;
const MAX_RANGE_DAYS = 366;
const MAX_HISTORY_AGE_DAYS = 3653; // Ten years of prior requested history.
const MAX_NAVER_PAGES = 48;
const MAX_PROVIDER_RESPONSE_BYTES = 1024 * 1024;
const MAX_BATCH_RESPONSE_BYTES = 16 * 1024 * 1024;
const MAX_YAHOO_ROWS = 4000;
const MAX_YAHOO_SPLITS = 512;
const BATCH_SIZE = 8;
const TICKER_PATTERNS = { KRX: /^[0-9A-Z]{6}$/, US: /^[A-Z][A-Z0-9.-]{0,9}$/ };
const NAVER_PAGE_SIZE = 60;

function dateMs(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms : NaN;
}

function dateKey(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function parseHistoryRequest(data, now = Date.now()) {
  if (!data || typeof data !== "object" || Array.isArray(data)
      || Object.keys(data).length !== 3
      || !Object.hasOwn(data, "startDate") || !Object.hasOwn(data, "endDate")
      || !Object.hasOwn(data, "instruments") || !Number.isFinite(now)) return null;
  const start = dateMs(data?.startDate);
  const end = dateMs(data?.endDate);
  const todayInSeoul = dateKey(now + 9 * 3_600_000);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end
      || end - start >= MAX_RANGE_DAYS * DAY_MS || data.endDate >= todayInSeoul
      || dateMs(todayInSeoul) - start > MAX_HISTORY_AGE_DAYS * DAY_MS
      || !Array.isArray(data.instruments) || !data.instruments.length
      || data.instruments.length > BATCH_SIZE) return null;

  const instruments = [...new Set(data.instruments)];
  if (instruments.some((key) => {
    if (key === "FX:USDKRW") return false;
    if (typeof key !== "string") return true;
    const [market, ticker, extra] = key.split(":");
    return extra !== undefined || !Object.hasOwn(TICKER_PATTERNS, market)
      || !TICKER_PATTERNS[market].test(ticker || "");
  })) return null;
  return { start: start - LOOKBACK_DAYS * DAY_MS, end, instruments, now };
}

async function getJson(url, fetcher, signal, budget) {
  if (signal.aborted || budget.remaining <= 0) throw new Error("Market data request limit reached");
  const response = await fetcher(url, {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)])
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Market data request failed");
  }
  const advertisedBytes = Number(response.headers.get("content-length"));
  if (!response.body || advertisedBytes > MAX_PROVIDER_RESPONSE_BYTES) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Market data response exceeds size limit");
  }
  // Limit actual streamed bytes as well as the header. A server can omit the
  // header, and decompression may expand the response beyond its stated length.
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      budget.remaining -= value.byteLength;
      if (bytes > MAX_PROVIDER_RESPONSE_BYTES || budget.remaining < 0) {
        await reader.cancel().catch(() => {});
        throw new Error("Market data response exceeds size limit");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks, bytes).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

async function naverKrxCloses(ticker, { start, end }, fetcher, signal, budget) {
  const closes = {};
  let firstDate = Infinity;
  for (let page = 1; firstDate > start; page += 1) {
    if (page > MAX_NAVER_PAGES) throw new Error("Market data page limit reached");
    const url = new URL(`https://m.stock.naver.com/api/stock/${ticker}/price`);
    url.search = new URLSearchParams({ pageSize: NAVER_PAGE_SIZE, page });
    const rows = await getJson(url, fetcher, signal, budget);
    if (!Array.isArray(rows) || rows.length > NAVER_PAGE_SIZE) throw new Error("Invalid KRX rows");
    if (!rows.length) break;

    const oldest = dateMs(rows.at(-1)?.localTradedAt);
    if (!Number.isFinite(oldest) || oldest >= firstDate) throw new Error("Invalid KRX pagination");
    firstDate = oldest;
    for (const row of rows) {
      const date = dateMs(row.localTradedAt);
      const close = Number(String(row.closePrice ?? "").replaceAll(",", ""));
      if (date >= start && date <= end && Number.isFinite(close) && close > 0) {
        closes[row.localTradedAt] = close;
      }
    }
    if (rows.length < NAVER_PAGE_SIZE) break;
  }
  return closes;
}

async function naverKrxSessions({ start, end }, fetcher, signal, budget) {
  const url = new URL("https://api.stock.naver.com/chart/domestic/index/KOSPI/day");
  const compact = (ms) => `${dateKey(ms).replaceAll("-", "")}0000`;
  url.search = new URLSearchParams({ startDateTime: compact(start), endDateTime: compact(end + DAY_MS) });
  const rows = await getJson(url, fetcher, signal, budget);
  if (!Array.isArray(rows) || rows.length > MAX_RANGE_DAYS + LOOKBACK_DAYS + 2) throw new Error("Invalid KOSPI sessions");
  return rows.map((row) => String(row.localDate || "").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"))
    .filter((date) => dateMs(date) >= start && dateMs(date) <= end);
}

function yahooCloses(chart, symbol, { start, end }) {
  const series = chart?.chart?.result?.[0];
  const closes = series?.indicators?.quote?.[0]?.close;
  if (series?.meta?.symbol !== symbol || !Array.isArray(series.timestamp)
      || !Array.isArray(closes) || closes.length !== series.timestamp.length
      || closes.length > MAX_YAHOO_ROWS) throw new Error("Invalid Yahoo chart");
  const zone = symbol === "KRW=X" ? "Europe/London" : "America/New_York";
  if (series.meta.exchangeTimezoneName !== zone) throw new Error("Unexpected Yahoo exchange timezone");
  const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short" });
  const splitEvents = Object.values(series.events?.splits || {});
  if (splitEvents.length > MAX_YAHOO_SPLITS) throw new Error("Invalid Yahoo splits");
  const splits = splitEvents.map(({ date, numerator, denominator }) => {
    const ratio = Number(numerator) / Number(denominator);
    if (!Number.isFinite(date) || !Number.isFinite(ratio) || ratio <= 0) throw new Error("Invalid Yahoo split");
    return { date, ratio };
  });
  const result = {};
  series.timestamp.forEach((timestamp, index) => {
    if (!Number.isFinite(timestamp)) return;
    const date = formatter.format(timestamp * 1000);
    const ms = dateMs(date);
    if (!(ms >= start && ms <= end)) return;
    // Yahoo Close is split-adjusted. Recover the close on the share basis that day.
    const price = splits.reduce((close, split) => timestamp < split.date ? close * split.ratio : close, closes[index]);
    if (Number.isFinite(price) && price > 0 && (symbol !== "KRW=X" || (price >= 500 && price <= 3000))) {
      result[date] = price;
    }
  });
  return result;
}

async function fetchYahooSeries(symbol, range, fetcher, signal, budget) {
  const query = new URLSearchParams({
    period1: Math.floor(range.start / 1000) - 12 * 3600,
    // The response must include splits after the requested dates as well.
    period2: Math.ceil(range.now / 1000),
    interval: "1d", events: "splits", includePrePost: "false"
  });
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const chart = await getJson(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`, fetcher, signal, budget);
      return yahooCloses(chart, symbol, range);
    } catch (error) {
      if (host.startsWith("query2") || signal.aborted) throw error;
    }
  }
}

async function loadHistoricalPrices(range, fetcher = fetch) {
  const signal = AbortSignal.timeout(24_000);
  const budget = { remaining: MAX_BATCH_RESPONSE_BYTES };
  const fetchSessions = {
    KRX: () => naverKrxSessions(range, fetcher, signal, budget),
    US: async () => Object.keys(await fetchYahooSeries("^GSPC", range, fetcher, signal, budget))
  };
  const markets = [...new Set(range.instruments.map((key) => key.split(":")[0]))];
  const jobs = [
    ...markets.filter((market) => market !== "FX").map((market) => [market, fetchSessions[market]]),
    ...range.instruments.map((key) => {
      const [market, ticker] = key.split(":");
      return [key, () => market === "KRX"
        ? naverKrxCloses(ticker, range, fetcher, signal, budget)
        : fetchYahooSeries(market === "FX" ? "KRW=X" : ticker, range, fetcher, signal, budget)];
    })
  ];
  const results = await Promise.allSettled(jobs.map(([, fetchSeries]) => fetchSeries()));
  const sessions = {};
  const prices = {};
  results.forEach((result, index) => {
    if (result.status !== "fulfilled") return;
    const [key] = jobs[index];
    if (key.includes(":")) prices[key] = result.value;
    else sessions[key] = result.value.sort();
  });
  return { sessions, prices, retrievedAt: new Date().toISOString() };
}

module.exports = { parseHistoryRequest, loadHistoricalPrices, yahooCloses };
