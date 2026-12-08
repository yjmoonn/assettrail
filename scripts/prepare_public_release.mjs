// Build a gated external Hosting artifact only. This script cannot deploy,
// access a private user's records, or use the personal Firebase configuration.
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStagingSite, buildStagingPolicies, buildStagingHostingConfig, validateStagingFirebaseConfig } from './prepare_static_site.mjs';
import { cleanReleaseRevision, validatePublicReleaseEvidence } from './check_public_release.mjs';
import { renderPublicPrivacy } from './render_public_privacy.mjs';

export const PUBLIC_MARKET_URLS = Object.freeze({
  prices: 'https://yjmoonn.github.io/assettrail/prices.json',
  symbols: 'https://yjmoonn.github.io/assettrail/symbols.json'
});
const ROOT_KEYS = ['benchmarks', 'errors', 'finalCloseCertificate', 'fx', 'generatedAt', 'marketStatus', 'methodology', 'prices', 'symbolFile', 'symbolsGeneratedAt'];
const MARKET_KEYS = ['KRX', 'US'];
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value, keys) => isRecord(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const boundedText = (value, max = 300) => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value);
const date = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const instant = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const dateCounts = (value) => isRecord(value) && Object.keys(value).length <= 366
  && Object.entries(value).every(([day, count]) => date(day) && Number.isSafeInteger(count) && count >= 0 && count <= 100000);
const fail = () => { throw new Error('Public market feed is missing, stale, incomplete, synthetic, or not in the reviewed public format.'); };

export function validatePublicMarketFeed(prices, symbols, now = Date.now()) {
  // Do not copy arbitrary files or user-supplied financial data into a public
  // deployment. These are the two pre-reviewed public market documents only.
  if (!exact(prices, ROOT_KEYS) || !exact(symbols, ['generatedAt', 'symbols']) || prices.symbolFile !== 'symbols.json'
      || !instant(prices.generatedAt) || Date.parse(prices.generatedAt) > now + 60_000
      || now - Date.parse(prices.generatedAt) > 7 * 24 * 60 * 60 * 1000
      || prices.symbolsGeneratedAt !== symbols.generatedAt || !instant(symbols.generatedAt)
      || !Array.isArray(prices.errors) || prices.errors.length !== 0
      || !exact(prices.prices, MARKET_KEYS) || !exact(symbols.symbols, MARKET_KEYS)) fail();
  const c = prices.finalCloseCertificate;
  if (!exact(c, ['checkedAt', 'marketSessions', 'status', 'validUntil', 'validUntilByMarket']) || c.status !== 'FINAL_CLOSE'
      || !instant(c.checkedAt) || !instant(c.validUntil) || Date.parse(c.validUntil) <= now
      || !exact(c.marketSessions, ['KRX', 'US', 'FX']) || !Object.values(c.marketSessions).every(date)
      || !exact(c.validUntilByMarket, ['KRX', 'US', 'FX']) || !Object.values(c.validUntilByMarket).every(instant)) fail();
  if (!exact(prices.fx, ['USDKRW']) || !exact(prices.fx.USDKRW, ['date', 'expectedSession', 'freshnessStatus', 'rate', 'retrievedAt', 'sessionStatus', 'source'])
      || !positive(prices.fx.USDKRW.rate) || !date(prices.fx.USDKRW.date) || !instant(prices.fx.USDKRW.retrievedAt)
      || ![prices.fx.USDKRW.expectedSession, prices.fx.USDKRW.freshnessStatus, prices.fx.USDKRW.sessionStatus, prices.fx.USDKRW.source].every((v) => boundedText(v))) fail();
  if (!exact(prices.marketStatus, ['KRX', 'US', 'FX']) || !Object.values(prices.marketStatus).every((v) =>
    exact(v, ['actualDates', 'collectedDates', 'expectedSession', 'status']) && dateCounts(v.actualDates) && dateCounts(v.collectedDates)
    && date(v.expectedSession) && boundedText(v.status))) fail();
  if (!exact(prices.methodology, ['benchmarkBasis', 'distributionTreatment', 'fxValuationTiming', 'priceBasis', 'quoteCurrencyByMarket', 'totalReturn', 'valuationTiming'])
      || typeof prices.methodology.totalReturn !== 'boolean' || !exact(prices.methodology.quoteCurrencyByMarket, MARKET_KEYS)
      || !Object.values(prices.methodology.quoteCurrencyByMarket).every((v) => boundedText(v, 12))
      || !['benchmarkBasis', 'distributionTreatment', 'fxValuationTiming', 'priceBasis', 'valuationTiming'].every((k) => boundedText(prices.methodology[k]))) fail();
  if (!exact(prices.benchmarks, ['KOSPI', 'SP500']) || !Object.values(prices.benchmarks).every((v) =>
    exact(v, ['date', 'distributionTreatment', 'level', 'levelUnit', 'name', 'priceBasis', 'quoteCurrency', 'sessionStatus', 'source', 'symbol', 'totalReturn'])
    && date(v.date) && positive(v.level) && typeof v.totalReturn === 'boolean'
    && ['distributionTreatment', 'levelUnit', 'name', 'priceBasis', 'quoteCurrency', 'sessionStatus', 'source', 'symbol'].every((k) => boundedText(v[k])))) fail();
  for (const market of MARKET_KEYS) {
    const p = prices.prices[market]; const s = symbols.symbols[market];
    if (!isRecord(p) || !isRecord(s)) fail();
    const pEntries = Object.entries(p); const sEntries = Object.entries(s);
    if (pEntries.length < (market === 'KRX' ? 1000 : 1) || pEntries.length > 100000 || sEntries.length < pEntries.length || sEntries.length > 100000) fail();
    const validTicker = market === 'KRX' ? (v) => /^[A-Z0-9]{6}$/.test(v) : (v) => /^[A-Z0-9][A-Z0-9.$\-]{0,19}$/.test(v);
    if (!pEntries.every(([ticker, v]) => validTicker(ticker) && Object.hasOwn(s, ticker)
      && exact(v, ['close', 'date', 'kind', 'name', 'sessionStatus', 'source']) && positive(v.close) && date(v.date)
      && ['kind', 'name', 'sessionStatus', 'source'].every((k) => boundedText(v[k])))
      || !sEntries.every(([ticker, v]) => validTicker(ticker) && exact(v, ['kind', 'name', 'source'])
        && ['kind', 'name', 'source'].every((k) => boundedText(v[k])))) fail();
  }
  return true;
}

async function fetchCheckedJson(url, fetchImpl, maxBytes = 8 * 1024 * 1024) {
  const response = await fetchImpl(url, { method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !response.body) fail();
  if (!/^application\/json\b/i.test(response.headers.get('content-type') || '')) fail();
  const reader = response.body.getReader(); const chunks = []; let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.byteLength; if (length > maxBytes) fail(); chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } finally { await reader.cancel().catch(() => {}); }
}

export async function buildExternalRelease({ destination, firebaseConfig, evidence, expectedRevision, mode = 'pilot', now = Date.now(), fetchImpl = fetch }) {
  const config = validateStagingFirebaseConfig(firebaseConfig);
  if (!config.appCheckSiteKey) throw new Error('External release blocked: verified public App Check site key is required.');
  const context = { expectedRevision, targetProjectId: config.projectId, now, mode };
  const result = validatePublicReleaseEvidence(evidence, context);
  if (!result.ok) throw new Error(`External release blocked: ${result.errors.join(', ')}`);
  if (![`${config.projectId}.web.app`, `${config.projectId}.firebaseapp.com`].some((host) => evidence.target.hostingOrigin === `https://${host}`)) {
    throw new Error('External release must explicitly match the reviewed default Hosting origin.');
  }
  // An incomplete evidence file results in no network request and no artifact.
  const [prices, symbols] = await Promise.all([fetchCheckedJson(PUBLIC_MARKET_URLS.prices, fetchImpl), fetchCheckedJson(PUBLIC_MARKET_URLS.symbols, fetchImpl)]);
  validatePublicMarketFeed(prices, symbols, now);
  const finalPolicyHtml = renderPublicPrivacy(evidence, context);
  const stage = await buildStagingSite({ destination, firebaseConfig: config });
  // Remove the staging deployment descriptor before replacing any synthetic
  // file; the separate external-release descriptor is created LAST.
  await unlink(stage.hostingConfig);
  const configPath = join(stage.publicDir, 'firebase-config.js');
  const { appCheckSiteKey, ...webConfig } = config;
  await writeFile(configPath, `window.firebaseConfig = ${JSON.stringify(webConfig, null, 2)};\nwindow.assetTrailAppCheckSiteKey = ${JSON.stringify(appCheckSiteKey)};\nwindow.assetTrailPublicRelease = true;\nwindow.assetTrailPublicAccessMode = ${JSON.stringify(mode)};\n`);
  const indexPath = join(stage.publicDir, 'index.html');
  let index = await readFile(indexPath, 'utf8');
  const csp = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/g;
  const notice = /<aside class="notice" role="status" id="staging-only-notice">[^]*?<\/aside>/g;
  if ([...index.matchAll(csp)].length !== 1 || [...index.matchAll(notice)].length !== 1) throw new Error('Reviewed staging template changed; external build blocked.');
  index = index.replace(csp, `<meta http-equiv="Content-Security-Policy" content="${buildStagingPolicies(config, { allowPublicPriceFeed: true }).main}">`)
    .replace(notice, mode === 'pilot' ? '<aside class="notice" role="status"><strong>초대 기반 시험 운영</strong> — 초대받은 사용자의 클라우드 기능만 제공됩니다.</aside>' : '');
  if (mode === 'general') index = index.replace(/\s*<meta name="robots" content="noindex, nofollow">/, '');
  await writeFile(indexPath, index);
  await writeFile(join(stage.publicDir, 'privacy.html'), finalPolicyHtml);
  await writeFile(join(stage.publicDir, 'prices.json'), JSON.stringify(prices) + '\n');
  await writeFile(join(stage.publicDir, 'symbols.json'), JSON.stringify(symbols) + '\n');
  const hosting = buildStagingHostingConfig(config, { allowPublicPriceFeed: true });
  if (mode === 'general') for (const rule of hosting.hosting.headers) rule.headers = rule.headers.filter((header) => header.key !== 'X-Robots-Tag');
  // Hosting only, never implicitly deploy Functions, Rules or personal config.
  const releaseHosting = join(resolve(destination), 'firebase.release-hosting.json');
  await writeFile(releaseHosting, JSON.stringify({ hosting: hosting.hosting }, null, 2) + '\n', { flag: 'wx' });
  return { publicDir: stage.publicDir, hostingConfig: releaseHosting, projectId: config.projectId };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [evidencePath, configPath, destination, mode = 'pilot'] = process.argv.slice(2);
  if (!evidencePath || !configPath || !destination) {
    console.error('Usage: node scripts/prepare_public_release.mjs <private evidence JSON> <public Firebase client JSON> <new output directory> [pilot|general]');
    process.exitCode = 1;
  } else {
    try {
      await buildExternalRelease({ destination, firebaseConfig: JSON.parse(readFileSync(configPath, 'utf8')),
        evidence: JSON.parse(readFileSync(evidencePath, 'utf8')), expectedRevision: cleanReleaseRevision(), mode });
      console.log('Prepared a Hosting-only external artifact; this command did not deploy it.');
    } catch (error) {
      console.error(error instanceof Error && /^(External release blocked:|Public market feed|Reviewed staging template|External release must)/.test(error.message) ? error.message : 'External release build failed safely. Review configuration and source requirements.');
      process.exitCode = 1;
    }
  }
}
