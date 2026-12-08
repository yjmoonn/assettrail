// Optional external-project staging artifact builder. Never deploys, reads
// production data, runs a price generator, or copies the personal Firebase
// config. Production release is intentionally not a mode of this command.
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, posix, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SOURCE_ROOT = fileURLToPath(new URL("../", import.meta.url));
export const PERSONAL_PROJECT_ID = "assettrail-6f676";
export const SYNTHETIC_PROJECT_ID = "demo-assettrail-hosting";
export const STATIC_SITE_FILES = Object.freeze([
  "index.html", "privacy.html", "privacy.css", "app.js", "account-erasure-engine.js",
  "decision-engine.js", "action-engine.js", "ledger-engine.js", "performance-engine.js",
  "broker-csv-engine.js", "broker-csv-adapter-standard.js", "external-data-engine.js",
  "etf-exposure-engine.js", "ai-report-engine.js", "ai-review-export-engine.js",
  "history-repository.js", "styles.css", "assettrail-tokens.css", "assettrail-mark.svg",
  "firebase-config.js", "prices.json", "symbols.json", ".nojekyll",
  "assets/pretendard-v1.3.9/PretendardVariable.woff2",
  "assets/pretendard-v1.3.9/LICENSE.txt",
  "assets/firebase-v12.19.0/firebase-app.js",
  "assets/firebase-v12.19.0/firebase-auth.js",
  "assets/firebase-v12.19.0/firebase-firestore.js",
  "assets/firebase-v12.19.0/firebase-functions.js",
  "assets/firebase-v12.19.0/firebase-app-check.js",
  "assets/firebase-v12.19.0/LICENSE.txt",
  "assets/firebase-v12.19.0/manifest.json"
]);
const GENERATED_FILES = new Set(["index.html", "privacy.html", "firebase-config.js", "prices.json", "symbols.json"]);
const REQUIRED_CONFIG_KEYS = ["apiKey", "authDomain", "projectId", "appId"];
const OPTIONAL_CONFIG_KEYS = ["messagingSenderId", "storageBucket", "measurementId", "appCheckSiteKey"];

function isInside(parent, child) {
  const path = relative(parent, child);
  return path === "" || (!path.startsWith("../") && path !== ".." && !isAbsolute(path));
}

function fail(message) {
  // Errors must never include input Firebase config values or file contents.
  throw new Error(message);
}

export function validateStagingFirebaseConfig(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    fail("Expected a public Firebase web client configuration object.");
  }
  const keys = Object.keys(value);
  if (keys.some((key) => !REQUIRED_CONFIG_KEYS.includes(key) && !OPTIONAL_CONFIG_KEYS.includes(key)) ||
      REQUIRED_CONFIG_KEYS.some((key) => !Object.hasOwn(value, key)) ||
      keys.some((key) => typeof value[key] !== "string" || value[key].length > 200)) {
    fail("Only standard Firebase web configuration fields are allowed; do not supply service-account credentials.");
  }
  const { apiKey, authDomain, projectId, appId } = value;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || projectId === PERSONAL_PROJECT_ID) {
    fail("An independent non-personal Firebase project is required.");
  }
  if (authDomain !== `${projectId}.firebaseapp.com` && authDomain !== `${projectId}.web.app`) {
    fail("Use the independent project's own default Firebase auth domain; no other domains are accepted.");
  }
  if (!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey) || !/^1:\d{1,20}:web:[a-f0-9]{8,64}$/i.test(appId)) {
    fail("Expected a standard Firebase browser API key and web app ID.");
  }
  if (Object.hasOwn(value, "messagingSenderId") && !/^\d{1,20}$/.test(value.messagingSenderId)) {
    fail("Invalid standard messaging sender ID.");
  }
  if (Object.hasOwn(value, "storageBucket") &&
      ![`${projectId}.appspot.com`, `${projectId}.firebasestorage.app`].includes(value.storageBucket)) {
    fail("Storage bucket must belong to the same independent project.");
  }
  if (Object.hasOwn(value, "measurementId") && !/^G-[A-Z0-9]{4,32}$/.test(value.measurementId)) {
    fail("Invalid standard measurement ID.");
  }
  if (Object.hasOwn(value, "appCheckSiteKey") && !/^[A-Za-z0-9_-]{20,128}$/.test(value.appCheckSiteKey)) {
    fail("Expected a bounded public reCAPTCHA Enterprise web site key, not a secret or debug token.");
  }
  // The staging app doesn't use Analytics or Storage. Do not publish these
  // optional configuration fields. The optional App Check site key is public,
  // validated, and rendered separately from the Firebase SDK config object.
  return { apiKey, authDomain, projectId, appId, ...(value.appCheckSiteKey ? { appCheckSiteKey: value.appCheckSiteKey } : {}) };
}

export function buildStagingPolicies(firebaseConfig, { allowPublicPriceFeed = false } = {}) {
  const config = firebaseConfig === null ? null : validateStagingFirebaseConfig(firebaseConfig);
  if (allowPublicPriceFeed && !config) fail("An offline synthetic build cannot use an external price feed.");
  // Google reCAPTCHA Enterprise loaders and widget frames are path-scoped.
  // The locked App Check SDK exchanges the attestation at the /v1 endpoint of
  // content-firebaseappcheck.googleapis.com. No key means no such permissions.
  const appCheckScript = config?.appCheckSiteKey
    ? " https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/" : "";
  const appCheckConnect = config?.appCheckSiteKey
    ? " https://www.google.com/recaptcha/ https://content-firebaseappcheck.googleapis.com/v1/" : "";
  const appCheckFrame = config?.appCheckSiteKey
    ? " https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/" : "";
  const scriptSrc = config ? `'self' https://apis.google.com${appCheckScript}` : "'self'";
  // Internal policy helper for an explicitly approved future external release
  // wrapper. The staging CLI never enables this option.
  const publicPriceFeed = allowPublicPriceFeed
    ? " https://yjmoonn.github.io/assettrail/prices.json https://yjmoonn.github.io/assettrail/symbols.json"
    : "";
  const connectSrc = config
    ? `'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://${config.authDomain} https://us-central1-${config.projectId}.cloudfunctions.net${publicPriceFeed}${appCheckConnect}`
    : "'self'";
  const frameSrc = config ? `https://${config.authDomain} https://accounts.google.com${appCheckFrame}` : "'none'";
  // The old personal Pages price fallback must be blocked on the independent
  // origin. Both staging price files are mandatory, local synthetic fixtures.
  const main = [
    "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'",
    `script-src ${scriptSrc}`, "script-src-attr 'none'", "style-src 'self'",
    "style-src-attr 'unsafe-inline'", "font-src 'self'", "img-src 'self'",
    `connect-src ${connectSrc}`, `frame-src ${frameSrc}`, "worker-src 'none'", "manifest-src 'none'"
  ].join("; ");
  const privacy = [
    "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'",
    "script-src 'none'", "style-src 'self'", "font-src 'self'", "img-src 'self'"
  ].join("; ");
  return { main, privacy };
}

function responseHeaders(policy = null) {
  return [
    ...(policy ? [{ key: "Content-Security-Policy", value: `${policy}; frame-ancestors 'none'` }] : []),
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Cache-Control", value: "no-store" },
    { key: "X-Robots-Tag", value: "noindex, nofollow" }
  ];
}

export function buildStagingHostingConfig(firebaseConfig, policyOptions = {}) {
  const config = firebaseConfig === null ? null : validateStagingFirebaseConfig(firebaseConfig);
  const projectId = config?.projectId || SYNTHETIC_PROJECT_ID;
  const policies = buildStagingPolicies(config, policyOptions);
  return {
    hosting: {
      site: projectId,
      public: "public",
      ignore: ["**/.*", "**/node_modules/**"],
      cleanUrls: false,
      // Match only the reviewed static paths. A blanket frame-ancestors/XFO
      // rule may otherwise interfere with Firebase's reserved /__/auth helper.
      headers: [
        { source: "/", headers: responseHeaders(policies.main) },
        ...STATIC_SITE_FILES.filter((file) => file !== ".nojekyll").map((file) => ({
          source: `/${file}`,
          headers: responseHeaders(file === "index.html" ? policies.main : file === "privacy.html" ? policies.privacy : null)
        }))
      ]
    },
    emulators: {
      hosting: { host: "127.0.0.1", port: 5000 },
      ui: { enabled: false }
    }
  };
}

function renderStagingPage(html, policy, main) {
  const policyPattern = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/g;
  if ([...html.matchAll(policyPattern)].length !== 1 || !html.includes("<body>")) {
    fail("Expected a single reviewed CSP meta tag and body in the page template.");
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  const robots = main ? '\n    <meta name="robots" content="noindex, nofollow">' : "";
  const warning = '<aside class="notice" role="status" id="staging-only-notice"><strong>검증 전용 · 외부 공개 전 단계</strong> — 실제 개인정보 또는 금융정보를 입력하지 마세요. 가상 가격표와 합성 데이터만 사용합니다.</aside>';
  return html.replace(policyPattern, meta + robots).replace("<body>", `<body>\n    ${warning}`);
}

export function makeSyntheticPriceData(now = new Date()) {
  const generatedAt = now.toISOString();
  const date = generatedAt.slice(0, 10);
  const validUntil = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const symbols = {
    KRX: { "000000": { name: "검증 전용 가상 국내 종목", kind: "STOCK" } },
    US: { "ZZDEMO": { name: "검증 전용 가상 해외 종목", kind: "STOCK" } }
  };
  return {
    prices: {
      generatedAt, syntheticFixture: true,
      methodology: {
        priceBasis: "unadjusted_close",
        distributionTreatment: "excluded",
        valuationTiming: "LATEST_COMPLETED_SESSION"
      },
      finalCloseCertificate: {
        status: "FINAL_CLOSE", checkedAt: generatedAt, validUntil,
        marketSessions: { KRX: date, US: date, FX: date }
      },
      prices: {
        KRX: { "000000": { close: 10000, date, name: symbols.KRX["000000"].name, sessionStatus: "FINAL_CLOSE" } },
        US: { "ZZDEMO": { close: 100, date, name: symbols.US.ZZDEMO.name, sessionStatus: "FINAL_CLOSE" } }
      },
      fx: { USDKRW: { rate: 1300, date, source: "SYNTHETIC_FIXTURE", sessionStatus: "FINAL_CLOSE" } },
      errors: []
    },
    symbols: { generatedAt, syntheticFixture: true, symbols }
  };
}

async function reviewedSource(file) {
  const source = join(SOURCE_ROOT, file);
  const info = await lstat(source);
  if (!info.isFile() || await realpath(source) !== join(await realpath(SOURCE_ROOT), file)) {
    fail("An allowlisted site file is not a regular file in the repository.");
  }
  return source;
}

function assertLocalResourceReferences(htmlOrCss) {
  const references = [
    ...htmlOrCss.matchAll(/(?:src|href)=["']([^"']+)["']/g),
    ...htmlOrCss.matchAll(/url\(["']?([^"')]+)["']?\)/g)
  ].map((match) => match[1].split(/[?#]/, 1)[0])
    .filter((ref) => ref && !/^(?:[a-z]+:|\/\/|#)/i.test(ref));
  if (references.some((ref) => !STATIC_SITE_FILES.includes(posix.normalize(ref)))) {
    fail("A page or stylesheet references an unreviewed local runtime file.");
  }
}

export async function buildStagingSite({ destination, firebaseConfig }) {
  const config = firebaseConfig === null ? null : validateStagingFirebaseConfig(firebaseConfig);
  const target = resolve(destination);
  const sourceRoot = await realpath(SOURCE_ROOT);
  const dist = join(sourceRoot, "dist");
  // Avoid writing generated artifacts over source or Pages artifacts.
  if (isInside(sourceRoot, target) && (target === dist || !isInside(dist, target))) {
    fail("Inside the repository, staging output must be a new directory under dist/.");
  }
  await mkdir(dirname(target), { recursive: true });
  const resolvedTarget = join(await realpath(dirname(target)), basename(target));
  if (isInside(sourceRoot, resolvedTarget) && (resolvedTarget === dist || !isInside(dist, resolvedTarget))) {
    fail("Staging output cannot resolve into the repository source tree.");
  }
  // Never remove previous builds, follow public output symlinks, or overwrite
  // an existing directory. An incomplete build cannot be reused as release.
  await mkdir(target);
  const publicDir = join(target, "public");
  await mkdir(publicDir);
  const policies = buildStagingPolicies(config);

  for (const file of STATIC_SITE_FILES) {
    if (GENERATED_FILES.has(file)) continue;
    const output = join(publicDir, file);
    await mkdir(dirname(output), { recursive: true });
    await copyFile(await reviewedSource(file), output, constants.COPYFILE_EXCL);
  }
  const fixture = makeSyntheticPriceData();
  const { appCheckSiteKey, ...webConfig } = config || {};
  const appCheckConfig = appCheckSiteKey
    ? `window.assetTrailAppCheckSiteKey = ${JSON.stringify(appCheckSiteKey)};\n` : "";
  const generated = {
    "index.html": renderStagingPage(await readFile(await reviewedSource("index.html"), "utf8"), policies.main, true),
    "privacy.html": renderStagingPage(await readFile(await reviewedSource("privacy.html"), "utf8"), policies.privacy, false),
    "firebase-config.js": `window.firebaseConfig = ${JSON.stringify(webConfig, null, 2)};\n${appCheckConfig}`,
    "prices.json": JSON.stringify(fixture.prices) + "\n",
    "symbols.json": JSON.stringify(fixture.symbols) + "\n"
  };
  for (const source of [generated["index.html"], generated["privacy.html"],
    await readFile(await reviewedSource("styles.css"), "utf8"),
    await readFile(await reviewedSource("privacy.css"), "utf8")]) {
    assertLocalResourceReferences(source);
  }
  for (const [file, content] of Object.entries(generated)) {
    await writeFile(join(publicDir, file), content, { flag: "wx" });
  }
  // This configuration is created last, separately from the public directory.
  // It contains no Functions, Firestore, production project aliases or deploy command.
  const hostingConfig = join(target, "firebase.hosting.json");
  await writeFile(hostingConfig, JSON.stringify(buildStagingHostingConfig(config), null, 2) + "\n", { flag: "wx" });
  return { publicDir, hostingConfig, projectId: config?.projectId || SYNTHETIC_PROJECT_ID };
}

async function readPublicConfig(path) {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.size > 16 * 1024) fail("Invalid public client configuration file.");
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    fail("Could not read the public Firebase web client JSON configuration.");
  }
}

async function main(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--synthetic" && options.synthetic === undefined) options.synthetic = true;
    else if (["--staging-config", "--output"].includes(flag) && options[flag] === undefined && args[index + 1] && !args[index + 1].startsWith("--")) {
      options[flag] = args[++index];
    } else fail("Use --synthetic or --staging-config <public-web-config.json> and --output <new-directory>. No release mode exists.");
  }
  if (!options["--output"] || Boolean(options.synthetic) === Boolean(options["--staging-config"])) {
    fail("Choose exactly one staging mode and a new output directory.");
  }
  const firebaseConfig = options.synthetic ? null : await readPublicConfig(options["--staging-config"]);
  if (!options.synthetic && firebaseConfig === null) fail("Expected a public Firebase web configuration object.");
  const artifact = await buildStagingSite({ destination: options["--output"], firebaseConfig });
  console.log(`Staging-only static files: ${artifact.publicDir}`);
  console.log(`Hosting config (not deployed): ${artifact.hostingConfig}`);
  console.log("Synthetic price data only. External public release is not authorized by this build.");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(() => {
    // Filesystem and parse errors can include input paths or data. Keep CLI
    // diagnostics deliberately limited.
    console.error("Staging build stopped. Check mode, independent public configuration, new output directory, and allowlisted source files. No deployment was attempted.");
    process.exitCode = 1;
  });
}
