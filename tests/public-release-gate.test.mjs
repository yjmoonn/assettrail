import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PUBLIC_RELEASE_CHECKS, validatePublicReleaseEvidence } from '../scripts/check_public_release.mjs';
import { renderPublicPrivacy } from '../scripts/render_public_privacy.mjs';
import { buildExternalRelease, PUBLIC_MARKET_URLS, validatePublicMarketFeed } from '../scripts/prepare_public_release.mjs';
const revision = 'f'.repeat(40);
const project = 'assettrail-release-fixture';
const today = '2026-12-08';
const ctx = { expectedRevision: revision, targetProjectId: project, now: Date.parse(`${today}T12:00:00Z`), mode: 'pilot' };
const sample = {
  schemaVersion: 1, mode: 'pilot',
  target: { projectId: project, hostingOrigin: `https://${project}.web.app`, revision },
  operator: { publicName: 'Synthetic Operator <text>', contactEmail: 'support@synthetic-mail-fixture.com' },
  privacy: { effectiveDate: today, serviceBackupDays: 30, applicationLogDays: 30,
    requiredAuditRetention: 'Synthetic mandatory audit policy', firestoreRegion: 'synthetic region', functionsRegion: 'synthetic region',
    processors: [ { name: 'Synthetic Auth', purpose: 'Synthetic purpose', data: 'Synthetic data', processingRegions: 'Synthetic region' },
      { name: 'Synthetic Hosting', purpose: 'Synthetic purpose', data: 'Synthetic data', processingRegions: 'Synthetic region' } ] },
  budget: { currency: 'KRW', monthlyAlertAmount: 10000 },
  checks: Object.fromEntries(PUBLIC_RELEASE_CHECKS.map((name) => [name, { passed: true, verifiedAt: today, evidence: 'Synthetic test evidence only' }]))
};
const clone = () => structuredClone(sample);
assert.deepEqual(validatePublicReleaseEvidence(sample, ctx), { ok: true, errors: [] });
const template = JSON.parse(readFileSync(new URL('../docs/public_release_evidence.template.json', import.meta.url), 'utf8'));
assert.equal(validatePublicReleaseEvidence(template, ctx).ok, false);
for (const name of PUBLIC_RELEASE_CHECKS) {
  const missing = clone(); delete missing.checks[name];
  assert.ok(validatePublicReleaseEvidence(missing, ctx).errors.includes(`checks.${name}`));
}
const old = clone(); old.checks.googleSignInAndSyncVerified.verifiedAt = '2026-11-01';
assert.ok(validatePublicReleaseEvidence(old, ctx).errors.includes('checks.googleSignInAndSyncVerified'));
const other = clone(); other.target.revision = 'a'.repeat(40);
assert.ok(validatePublicReleaseEvidence(other, ctx).errors.includes('target.revision'));
const personal = clone(); personal.target.projectId = 'assettrail-6f676';
assert.ok(validatePublicReleaseEvidence(personal, { ...ctx, targetProjectId: personal.target.projectId }).errors.includes('target.projectId'));
const placeholder = clone(); placeholder.operator.contactEmail = 'support@example.com';
assert.ok(validatePublicReleaseEvidence(placeholder, ctx).errors.includes('operator.contactEmail'));
const backup = clone(); backup.privacy.serviceBackupDays = 120;
assert.ok(validatePublicReleaseEvidence(backup, ctx).errors.includes('privacy.serviceBackupDays'));
assert.throws(() => renderPublicPrivacy(template, ctx), /blocked/);
const html = renderPublicPrivacy(sample, ctx);
assert.match(html, /Synthetic Operator &lt;text&gt;/);
assert.doesNotMatch(html, /Synthetic Operator <text>/);
assert.match(html, /30일/);
assert.match(html, /noindex/);
const general = clone(); general.mode = 'general';
assert.ok(validatePublicReleaseEvidence(general, { ...ctx, mode: 'general' }).errors.includes('checks.pilotObservationCompleted'));
general.pilotObservationDays = 7;
general.checks.pilotObservationCompleted = { passed: true, evidence: 'Synthetic observation only', verifiedAt: today };
assert.equal(validatePublicReleaseEvidence(general, { ...ctx, mode: 'general' }).ok, true);
assert.doesNotMatch(renderPublicPrivacy(general, { ...ctx, mode: 'general' }), /noindex/);
console.log('External release fails closed without complete evidence; final privacy renderer and pilot/general gates passed with synthetic evidence.');

// The release builder is tested only with synthetic public market-shaped data,
// a fake project and mock network responses. Nothing is deployed.
const config = { apiKey: 'AIza' + 'A'.repeat(35), authDomain: `${project}.firebaseapp.com`, projectId: project, appId: '1:123:web:abcdef1234', appCheckSiteKey: '6L' + 'A'.repeat(38) };
const stamp = `${today}T10:00:00Z`;
const future = '2026-12-09T10:00:00Z';
const price = { close: 100, date: today, kind: 'STOCK', name: 'Synthetic public market record', sessionStatus: 'FINAL_CLOSE', source: 'synthetic fixture' };
const symbol = { kind: 'STOCK', name: 'Synthetic public market record', source: 'synthetic fixture' };
const testKRX = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [String(i).padStart(6, '0'), { ...price }]));
const krxSymbols = Object.fromEntries(Object.keys(testKRX).map((k) => [k, { ...symbol }]));
const status = { actualDates: { [today]: 1 }, collectedDates: { [today]: 1 }, expectedSession: today, status: 'CURRENT' };
const benchmark = { date: today, distributionTreatment: 'excluded', level: 100, levelUnit: 'index', name: 'Synthetic index', priceBasis: 'unadjusted_close', quoteCurrency: 'KRW', sessionStatus: 'FINAL_CLOSE', source: 'fixture', symbol: 'DEMO', totalReturn: false };
const prices = { generatedAt: stamp, symbolsGeneratedAt: stamp, symbolFile: 'symbols.json', errors: [],
  finalCloseCertificate: { checkedAt: stamp, marketSessions: { KRX: today, US: today, FX: today }, status: 'FINAL_CLOSE', validUntil: future, validUntilByMarket: { KRX: future, US: future, FX: future } },
  fx: { USDKRW: { date: today, expectedSession: today, freshnessStatus: 'CURRENT', rate: 1300, retrievedAt: stamp, sessionStatus: 'FINAL_CLOSE', source: 'fixture' } },
  marketStatus: { KRX: status, US: status, FX: status }, benchmarks: { KOSPI: benchmark, SP500: benchmark },
  methodology: { benchmarkBasis: 'price', distributionTreatment: 'excluded', fxValuationTiming: 'latest', priceBasis: 'unadjusted_close', quoteCurrencyByMarket: { KRX: 'KRW', US: 'USD' }, totalReturn: false, valuationTiming: 'LATEST_COMPLETED_SESSION' },
  prices: { KRX: testKRX, US: { DEMO: price } } };
const symbols = { generatedAt: stamp, symbols: { KRX: krxSymbols, US: { DEMO: symbol } } };
assert.equal(validatePublicMarketFeed(prices, symbols, ctx.now), true);
assert.throws(() => validatePublicMarketFeed({ ...prices, syntheticFixture: true }, symbols, ctx.now), /Public market feed/);
assert.throws(() => validatePublicMarketFeed(prices, symbols, Date.parse('2026-12-10T00:00:00Z')), /Public market feed/);
const calls = [];
const mockFetch = async (url, options) => {
  calls.push(url);
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.ok(Object.values(PUBLIC_MARKET_URLS).includes(url));
  return new Response(JSON.stringify(url === PUBLIC_MARKET_URLS.prices ? prices : symbols), { headers: { 'content-type': 'application/json' } });
};
const root = await mkdtemp(join(tmpdir(), 'assettrail-public-release-test-'));
try {
  await assert.rejects(buildExternalRelease({ destination: join(root, 'blocked'), firebaseConfig: config, evidence: template, expectedRevision: revision, now: ctx.now, fetchImpl: mockFetch }), /blocked/);
  assert.deepEqual(calls, []);
  assert.deepEqual(await readdir(root), []);
  const { appCheckSiteKey, ...withoutAppCheck } = config;
  await assert.rejects(buildExternalRelease({ destination: join(root, 'no-app-check'), firebaseConfig: withoutAppCheck, evidence: sample, expectedRevision: revision, now: ctx.now, fetchImpl: mockFetch }), /App Check/);
  assert.deepEqual(calls, []);
  const built = await buildExternalRelease({ destination: join(root, 'release'), firebaseConfig: config, evidence: sample, expectedRevision: revision, now: ctx.now, fetchImpl: mockFetch });
  assert.deepEqual(calls.sort(), Object.values(PUBLIC_MARKET_URLS).sort());
  const index = await readFile(join(built.publicDir, 'index.html'), 'utf8');
  assert.match(index, /초대 기반 시험 운영/);
  assert.doesNotMatch(index, /staging-only-notice|검증 전용 · 외부 공개 전 단계/);
  assert.match(index, /https:\/\/yjmoonn\.github\.io\/assettrail\/prices\.json/);
  assert.match(await readFile(join(built.publicDir, 'firebase-config.js'), 'utf8'), /assetTrailPublicRelease = true/);
  assert.doesNotMatch(await readFile(join(built.publicDir, 'privacy.html'), 'utf8'), /공개 전 초안/);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(built.hostingConfig, 'utf8'))), ['hosting']);
  assert.deepEqual((await readdir(join(root, 'release'))).sort(), ['firebase.release-hosting.json', 'public']);
} finally { await rm(root, { recursive: true, force: true }); }
console.log('External Hosting-only release artifact is generated only with valid evidence and reviewed market-shaped fixtures.');
