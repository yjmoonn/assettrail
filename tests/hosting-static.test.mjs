import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PERSONAL_PROJECT_ID,
  STATIC_SITE_FILES,
  SYNTHETIC_PROJECT_ID,
  buildStagingHostingConfig,
  buildStagingPolicies,
  buildStagingSite,
  validateStagingFirebaseConfig
} from "../scripts/prepare_static_site.mjs";

const read = async (path) => readFile(path, "utf8");
const repoConfig = JSON.parse(await read("firebase.json"));
assert.equal(repoConfig.hosting.public, "dist/hosting-disabled");
assert.equal(repoConfig.hosting.target, "assettrail-isolated-disabled");
assert.equal(repoConfig.firestore.rules, "firestore.rules");
assert.equal(repoConfig.functions.source, "functions");
const rc = JSON.parse(await read(".firebaserc"));
assert.ok(!JSON.stringify(rc.targets || {}).includes(repoConfig.hosting.target), "default Hosting must remain unconfigured");

// Keep one exact reviewed set of deployable files across the new builder and
// the existing Pages workflow. A future dependency addition must update both.
const workflow = await read(".github/workflows/deploy-pages.yml");
const manifest = workflow.match(/^  STATIC_SITE_FILES: >-\n((?:    [^\n]+\n)+)/m);
assert.ok(manifest, "Pages workflow's explicit runtime manifest is required");
assert.deepEqual(manifest[1].trim().split(/\s+/).sort(), [...STATIC_SITE_FILES].sort());

const fixtureConfig = {
  apiKey: "AIza" + "Z".repeat(35),
  authDomain: `${SYNTHETIC_PROJECT_ID}.firebaseapp.com`,
  projectId: SYNTHETIC_PROJECT_ID,
  appId: "1:123456:web:1234567890abcdef",
  messagingSenderId: "123456",
  storageBucket: `${SYNTHETIC_PROJECT_ID}.firebasestorage.app`,
  measurementId: "G-DEMO1234"
};
const { apiKey, authDomain, projectId, appId } = fixtureConfig;
const fakeAppCheckSiteKey = "6L" + "R".repeat(38);
const appCheckConfig = { ...fixtureConfig, appCheckSiteKey: fakeAppCheckSiteKey };
assert.deepEqual(validateStagingFirebaseConfig(fixtureConfig), { apiKey, authDomain, projectId, appId });
assert.deepEqual(validateStagingFirebaseConfig(appCheckConfig), { apiKey, authDomain, projectId, appId, appCheckSiteKey: fakeAppCheckSiteKey });
assert.throws(() => validateStagingFirebaseConfig({
  ...fixtureConfig,
  projectId: PERSONAL_PROJECT_ID,
  authDomain: `${PERSONAL_PROJECT_ID}.firebaseapp.com`
}), /independent non-personal/);
assert.throws(() => validateStagingFirebaseConfig({ ...fixtureConfig, authDomain: "unrelated.example.invalid" }), /own default Firebase auth domain/);
assert.throws(() => validateStagingFirebaseConfig({ ...fixtureConfig, private_key: "synthetic-not-a-key" }), /standard Firebase web configuration fields/);
assert.throws(() => validateStagingFirebaseConfig({ projectId: SYNTHETIC_PROJECT_ID }), /standard Firebase web configuration fields/);
assert.throws(() => validateStagingFirebaseConfig({ ...fixtureConfig, appCheckSiteKey: "too-short" }), /bounded public reCAPTCHA/);
assert.throws(() => validateStagingFirebaseConfig({ ...fixtureConfig, appCheckSiteKey: "A".repeat(129) }), /bounded public reCAPTCHA/);
assert.throws(() => validateStagingFirebaseConfig({ ...fixtureConfig, appCheckSiteKey: "has whitespace " + "A".repeat(20) }), /bounded public reCAPTCHA/);
assert.throws(() => buildStagingPolicies(null, { allowPublicPriceFeed: true }), /offline synthetic build/);
const releasePolicy = buildStagingPolicies(fixtureConfig, { allowPublicPriceFeed: true }).main;
assert.match(releasePolicy, /https:\/\/yjmoonn\.github\.io\/assettrail\/prices\.json/);
assert.match(releasePolicy, /https:\/\/yjmoonn\.github\.io\/assettrail\/symbols\.json/);
assert.doesNotMatch(releasePolicy, /https:\/\/yjmoonn\.github\.io\/assettrail\/\s/);
const policySources = (policy) => new Map(policy.split("; ").map((directive) => {
  const [name, ...sources] = directive.split(" ");
  return [name, sources];
}));
const baselineSources = policySources(buildStagingPolicies(fixtureConfig).main);
const appCheckSources = policySources(buildStagingPolicies(appCheckConfig).main);
const expectedExtraSources = new Map([
  ["script-src", ["https://www.google.com/recaptcha/", "https://www.gstatic.com/recaptcha/"]],
  ["frame-src", ["https://www.google.com/recaptcha/", "https://recaptcha.google.com/recaptcha/"]],
  ["connect-src", ["https://www.google.com/recaptcha/", "https://content-firebaseappcheck.googleapis.com/v1/"]]
]);
assert.deepEqual([...appCheckSources.keys()], [...baselineSources.keys()]);
for (const [directive, sources] of baselineSources) {
  assert.deepEqual(appCheckSources.get(directive), [...sources, ...(expectedExtraSources.get(directive) || [])],
    `only necessary reCAPTCHA/App Check path additions for ${directive}`);
}
assert.equal(buildStagingPolicies(appCheckConfig).privacy, buildStagingPolicies(fixtureConfig).privacy,
  "the scriptless privacy page must never allow the App Check provider");

function checkHeaders(config, firebaseConfig) {
  assert.equal(config.hosting.public, "public");
  assert.equal(config.hosting.site, firebaseConfig?.projectId || SYNTHETIC_PROJECT_ID);
  assert.equal(config.hosting.cleanUrls, false);
  assert.ok(!("firestore" in config) && !("functions" in config));
  assert.ok(config.hosting.headers.every(({ source }) => source.startsWith("/") && !source.includes("*") && !source.startsWith("/__/")));
  for (const path of ["/", "/index.html", "/privacy.html"]) {
    const headers = new Map(config.hosting.headers.find(({ source }) => source === path)?.headers.map(({ key, value }) => [key, value]));
    assert.match(headers.get("Content-Security-Policy"), /(?:^|; )frame-ancestors 'none'/);
    assert.equal(headers.get("X-Frame-Options"), "DENY");
    assert.equal(headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(headers.get("Strict-Transport-Security"), "max-age=31536000");
    assert.equal(headers.get("Cross-Origin-Opener-Policy"), "same-origin-allow-popups");
    assert.equal(headers.get("Cache-Control"), "no-store");
    assert.equal(headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.match(headers.get("Permissions-Policy"), /camera=\(\), microphone=\(\), geolocation=\(\)/);
    if (path === "/privacy.html") assert.match(headers.get("Content-Security-Policy"), /script-src 'none'/);
    else if (firebaseConfig) {
      assert.match(headers.get("Content-Security-Policy"), /script-src 'self' https:\/\/apis\.google\.com(?:;| )/);
      assert.ok(headers.get("Content-Security-Policy").includes(`https://${firebaseConfig.authDomain}`));
      assert.ok(headers.get("Content-Security-Policy").includes(`https://us-central1-${firebaseConfig.projectId}.cloudfunctions.net`));
    } else {
      assert.match(headers.get("Content-Security-Policy"), /connect-src 'self'; frame-src 'none'/);
      assert.doesNotMatch(headers.get("Content-Security-Policy"), /google|firebaseapp|cloudfunctions/);
    }
    assert.doesNotMatch(headers.get("Content-Security-Policy"), /gstatic\.com\/firebasejs\/|yjmoonn\.github\.io/);
    if (path === "/privacy.html" || !firebaseConfig?.appCheckSiteKey) {
      assert.doesNotMatch(headers.get("Content-Security-Policy"), /gstatic\.com|recaptcha|firebaseappcheck/);
    } else {
      assert.ok(headers.get("Content-Security-Policy").includes("https://www.gstatic.com/recaptcha/"));
      assert.ok(headers.get("Content-Security-Policy").includes("https://content-firebaseappcheck.googleapis.com/v1/"));
    }
  }
}

async function listFiles(root, prefix = "") {
  const files = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory()) files.push(...await listFiles(root, name + "/"));
    else {
      assert.ok(entry.isFile(), "staging artifact contains only regular files");
      files.push(name);
    }
  }
  return files;
}

const temporary = await mkdtemp(join(tmpdir(), "assettrail-hosting-static-"));
try {
  for (const [name, config] of [["offline", null], ["staging", fixtureConfig], ["staging-app-check", appCheckConfig]]) {
    const destination = join(temporary, name);
    const artifact = await buildStagingSite({ destination, firebaseConfig: config });
    assert.equal(artifact.projectId, SYNTHETIC_PROJECT_ID);
    assert.deepEqual((await listFiles(artifact.publicDir)).sort(), [...STATIC_SITE_FILES].sort());
    assert.deepEqual((await readdir(destination)).sort(), ["firebase.hosting.json", "public"]);
    const hosting = JSON.parse(await read(artifact.hostingConfig));
    checkHeaders(hosting, config);
    assert.deepEqual(hosting, buildStagingHostingConfig(config));
    for (const page of ["index.html", "privacy.html"]) {
      const html = await read(join(artifact.publicDir, page));
      assert.match(html, /검증 전용 · 외부 공개 전 단계/);
      assert.match(html, /실제 개인정보 또는 금융정보를 입력하지 마세요/);
      assert.match(html, /name="robots" content="noindex, nofollow"/);
      assert.ok(!html.includes(PERSONAL_PROJECT_ID));
      assert.doesNotMatch(html, /yjmoonn\.github\.io|gstatic\.com\/firebasejs\//);
      if (page === "privacy.html" || !config?.appCheckSiteKey) assert.doesNotMatch(html, /gstatic\.com|recaptcha|firebaseappcheck/);
      const policy = page === "index.html" ? buildStagingPolicies(config).main : buildStagingPolicies(config).privacy;
      assert.ok(html.includes(`content="${policy}"`), "meta and HTTP CSP must agree aside from HTTP-only frame ancestry");
      const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
        .map((match) => match[1].split(/[?#]/, 1)[0])
        .filter((ref) => ref && !/^(?:[a-z]+:|\/\/|#)/i.test(ref));
      for (const ref of refs) assert.ok((await stat(join(artifact.publicDir, ref))).isFile());
    }
    const configJs = await read(join(artifact.publicDir, "firebase-config.js"));
    assert.ok(configJs.startsWith("window.firebaseConfig = "));
    assert.ok(!configJs.includes(PERSONAL_PROJECT_ID));
    const [webConfigSource, appCheckSource] = configJs.split("\nwindow.assetTrailAppCheckSiteKey = ");
    assert.deepEqual(JSON.parse(webConfigSource.slice("window.firebaseConfig = ".length).trim().replace(/;$/, "")), config
      ? { apiKey, authDomain, projectId, appId }
      : {});
    if (config?.appCheckSiteKey) {
      assert.equal(JSON.parse(appCheckSource.trim().replace(/;$/, "")), config.appCheckSiteKey);
    } else {
      assert.equal(appCheckSource, undefined, "no App Check provider should be configured by default");
    }
    for (const filename of ["prices.json", "symbols.json"]) {
      assert.equal(JSON.parse(await read(join(artifact.publicDir, filename))).syntheticFixture, true);
    }
    await assert.rejects(() => buildStagingSite({ destination, firebaseConfig: config }), /exists/i);
  }

  const disabled = join(temporary, "not-a-release");
  assert.throws(() => execFileSync(process.execPath, ["scripts/prepare_static_site.mjs", "--release", "--output", disabled], { stdio: "pipe" }));
  await assert.rejects(stat(disabled), /ENOENT/);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
console.log("Independent Hosting static staging checks passed.");
