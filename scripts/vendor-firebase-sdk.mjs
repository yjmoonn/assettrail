// Reproduce the browser modules shipped by the locked Firebase npm package.
// No bundler or network access is needed. Run npm ci first; npm verifies the
// tarball's package-lock integrity. Never silently upgrade these artifacts.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const release = "12.19.0";
const upstreamCommit = "9045b759b70e9d19b8cf007d69d988893d845a1e";
const integrity = "sha512-kwXCLcI0ly2lkwygkbuRx6SsX3DSO96355YrWh9SWZ5ncsxK/y5cirn3sY6nZVSiBVE++2nL6Hchzu1EB8uohQ==";
const licenseSha256 = "065e45b5674f9bf76670496e5472611b3fbd87fbeaf99336725430a9909cb687";
const files = ["firebase-app.js", "firebase-app-check.js", "firebase-auth.js", "firebase-firestore.js", "firebase-functions.js"];
const packageRoot = path.join(root, "node_modules/firebase");
const outputRoot = path.join(root, `assets/firebase-v${release}`);
const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8")).packages["node_modules/firebase"];
const installed = JSON.parse(readFileSync(path.join(packageRoot, "package.json"), "utf8"));
const check = process.argv.includes("--check");
if (process.argv.slice(2).some((arg) => arg !== "--check")) throw new Error("Usage: vendor-firebase-sdk.mjs [--check]");
if (lock?.version !== release || lock?.integrity !== integrity || installed.version !== release) {
  throw new Error("Firebase release or package integrity changed. Review the new upstream package and license, regenerate vendor artifacts, and update all static manifests/imports.");
}
if (installed.license !== "Apache-2.0") throw new Error("Unexpected Firebase package license");
const license = readFileSync(path.join(outputRoot, "LICENSE.txt"));
if (sha256(license) !== licenseSha256) throw new Error("Firebase upstream LICENSE.txt differs from the verified release license");

const manifest = {
  package: "firebase",
  version: release,
  npmTarballIntegrity: integrity,
  upstreamCommit,
  licenseSource: `https://raw.githubusercontent.com/firebase/firebase-js-sdk/${upstreamCommit}/LICENSE`,
  licenseSha256,
  licenses: ["Apache-2.0", "BSD-3-Clause"],
  transformation: "Localize static Firebase module imports; omit source-map references; add modification notice. Original implementation otherwise preserved.",
  files: {}
};
const prefix = `https://www.gstatic.com/firebasejs/${release}/`;
function assertOrWrite(name, generated) {
  const destination = path.join(outputRoot, name);
  if (check) {
    const actual = readFileSync(destination);
    if (!actual.equals(Buffer.from(generated))) throw new Error(`Firebase vendor drift: ${name}`);
  } else {
    writeFileSync(destination, generated);
  }
}
for (const name of files) {
  const raw = readFileSync(path.join(packageRoot, name), "utf8");
  let rewritten = 0;
  const localized = raw.replace(/(\bfrom\s*)(["'])([^"']+)\2/g, (all, from, quote, specifier) => {
    if (!specifier.startsWith(prefix)) return all;
    const filename = specifier.slice(prefix.length);
    if (!files.includes(filename)) throw new Error(`Undeclared upstream browser module: ${filename}`);
    rewritten++;
    return `${from}${quote}./${filename}${quote}`;
  });
  if (rewritten !== (name === "firebase-app.js" ? 0 : 1)) throw new Error(`Unexpected import layout in ${name}`);
  if (/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](?:https?:)?\/\//.test(localized)) {
    throw new Error(`Remote module import remains in ${name}`);
  }
  const body = localized.replace(/^\/\/[#@]\s*sourceMappingURL=.*$/gm, "").trimEnd();
  const generated = `/* Firebase JS SDK v${release}; from the locked npm release. Modified by AssetTrail only to localize imports and remove source-map references. Apache-2.0 / BSD-3-Clause: see LICENSE.txt. */\n${body}\n`;
  assertOrWrite(name, generated);
  manifest.files[name] = {
    upstreamSha256: sha256(raw),
    vendoredSha256: sha256(generated),
    bytes: Buffer.byteLength(generated)
  };
}
assertOrWrite("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
const expectedFiles = [...files, "LICENSE.txt", "manifest.json"].sort();
if (JSON.stringify(readdirSync(outputRoot).sort()) !== JSON.stringify(expectedFiles)) throw new Error("Unexpected Firebase vendor file");
console.log(`Firebase ${release} vendor modules ${check ? "verified" : "generated"} (${files.length} modules).`);
