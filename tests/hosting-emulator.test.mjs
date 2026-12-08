// Local-only HTTP response test. A demo project and fake PUBLIC client config
// exercise the generated Hosting config without a browser executing Firebase
// authentication code, real credentials, or any external data requests.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  PERSONAL_PROJECT_ID,
  SYNTHETIC_PROJECT_ID,
  buildStagingPolicies,
  buildStagingSite
} from "../scripts/prepare_static_site.mjs";

async function freePort() {
  const reservation = createServer();
  await new Promise((done, reject) => reservation.listen(0, "127.0.0.1", done).once("error", reject));
  const { port } = reservation.address();
  await new Promise((done) => reservation.close(done));
  return port;
}

const firebase = resolve("node_modules/.bin/firebase");
const temporary = await mkdtemp(join(tmpdir(), "assettrail-hosting-emulator-"));
const baseConfig = {
  apiKey: "AIza" + "X".repeat(35),
  authDomain: `${SYNTHETIC_PROJECT_ID}.firebaseapp.com`,
  projectId: SYNTHETIC_PROJECT_ID,
  appId: "1:123:web:1234567890abcdef"
};
const appCheckConfig = { ...baseConfig, appCheckSiteKey: "6L" + "X".repeat(38) };
let child = null;
let output = "";
const record = (chunk) => { output = (output + chunk.toString()).slice(-16_000); };

async function shutdown() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const finished = new Promise((done) => child.once("exit", done));
  child.kill("SIGTERM");
  await Promise.race([finished, delay(5000)]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
    await finished;
  }
}

async function checkHosting(fakeConfig, label) {
  output = "";
  const build = await buildStagingSite({ destination: join(temporary, label), firebaseConfig: fakeConfig });
  const config = JSON.parse(await readFile(build.hostingConfig, "utf8"));
  const ports = new Set();
  while (ports.size < 3) ports.add(await freePort());
  const [port, hubPort, loggingPort] = ports;
  config.emulators = {
    hosting: { host: "127.0.0.1", port },
    hub: { host: "127.0.0.1", port: hubPort },
    logging: { host: "127.0.0.1", port: loggingPort },
    ui: { enabled: false }
  };
  await writeFile(build.hostingConfig, JSON.stringify(config));
  const home = join(temporary, label + "-home");
  await mkdir(home);
  const env = { ...process.env, CI: "true", HOME: home, XDG_CONFIG_HOME: home };
  for (const key of ["FIREBASE_TOKEN", "GOOGLE_APPLICATION_CREDENTIALS", "FIREBASE_CONFIG",
    "GOOGLE_CLOUD_PROJECT", "GCLOUD_PROJECT", "CLOUDSDK_CONFIG", "FIREBASE_EMULATOR_HUB",
    "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) delete env[key];
  child = spawn(firebase, ["emulators:start", "--only", "hosting", "--project", SYNTHETIC_PROJECT_ID,
    "--config", build.hostingConfig, "--non-interactive"], {
    cwd: resolve(build.publicDir, ".."),
    env,
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stdout.on("data", record);
  child.stderr.on("data", record);
  let childError = null;
  child.once("error", (error) => { childError = error; });
  const origin = `http://127.0.0.1:${port}`;
  const get = (path) => fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(2000) });

  let ready = false;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (childError || child.exitCode !== null || child.signalCode !== null) break;
    try {
      const response = await get("/");
      if (response.status === 200) {
        await response.text();
        ready = true;
        break;
      }
    } catch {}
    await delay(250);
  }
  assert.ok(ready, "isolated demo Hosting Emulator did not start");
  const policies = buildStagingPolicies(fakeConfig);
  for (const [path, policy] of [["/", policies.main], ["/index.html", policies.main], ["/privacy.html", policies.privacy]]) {
    const response = await get(path);
    assert.equal(response.status, 200, `${path} should be served locally`);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.equal(response.headers.get("content-security-policy"), `${policy}; frame-ancestors 'none'`);
    if (path === "/privacy.html" || !fakeConfig.appCheckSiteKey) {
      assert.doesNotMatch(response.headers.get("content-security-policy"), /recaptcha|firebaseappcheck/);
    } else {
      assert.match(response.headers.get("content-security-policy"), /https:\/\/www\.gstatic\.com\/recaptcha\//);
      assert.match(response.headers.get("content-security-policy"), /https:\/\/content-firebaseappcheck\.googleapis\.com\/v1\//);
    }
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin-allow-popups");
    assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.match(response.headers.get("permissions-policy"), /camera=\(\), microphone=\(\), geolocation=\(\)/);
    const html = await response.text();
    assert.match(html, /검증 전용 · 외부 공개 전 단계/);
    assert.ok(!html.includes(PERSONAL_PROJECT_ID));
  }
  const clientConfig = await get("/firebase-config.js");
  assert.equal(clientConfig.status, 200);
  assert.match(clientConfig.headers.get("content-type"), /javascript/);
  assert.equal(clientConfig.headers.get("x-content-type-options"), "nosniff");
  assert.equal(clientConfig.headers.get("cache-control"), "no-store");
  const clientSource = await clientConfig.text();
  assert.ok(clientSource.includes(SYNTHETIC_PROJECT_ID));
  assert.ok(!clientSource.includes(PERSONAL_PROJECT_ID));
  if (fakeConfig.appCheckSiteKey) {
    assert.ok(clientSource.includes(`window.assetTrailAppCheckSiteKey = ${JSON.stringify(fakeConfig.appCheckSiteKey)};`));
  } else {
    assert.doesNotMatch(clientSource, /assetTrailAppCheckSiteKey/);
  }
  const prices = await get("/prices.json");
  assert.equal(prices.status, 200);
  assert.equal((await prices.json()).syntheticFixture, true);
  const font = await get("/assets/pretendard-v1.3.9/PretendardVariable.woff2");
  assert.equal(font.status, 200);
  assert.match(font.headers.get("content-type"), /(?:font\/woff2|application\/font-woff2)/);
  await font.arrayBuffer();
  for (const moduleName of ["firebase-app.js", "firebase-app-check.js"]) {
    const sdk = await get(`/assets/firebase-v12.19.0/${moduleName}`);
    assert.equal(sdk.status, 200);
    assert.match(sdk.headers.get("content-type"), /javascript/);
    await sdk.text();
  }
  // The generated configuration and documentation are not public site assets.
  for (const path of ["/firebase.hosting.json", "/docs/HOSTING_RELEASE.md"]) {
    const response = await get(path);
    assert.equal(response.status, 404);
    await response.text();
  }
  console.log(`Independent Hosting Emulator (${label}): real HTTP response header and static-file checks passed on loopback.`);
  await shutdown();
  child = null;
}

try {
  await checkHosting(baseConfig, "without-app-check");
  await checkHosting(appCheckConfig, "with-app-check");
} catch (error) {
  console.error(output);
  throw error;
} finally {
  await shutdown();
  await rm(temporary, { recursive: true, force: true });
}
