// Source-level controls for the static site; this test makes no network requests.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const read = (filename) => readFileSync(filename, "utf8");

function inspectPage(filename) {
  const document = new JSDOM(read(filename)).window.document;
  const policies = document.querySelectorAll('meta[http-equiv="Content-Security-Policy"]');
  assert.equal(policies.length, 1, `${filename}: exactly one meta CSP`);
  const policy = policies[0];
  const resources = [...document.querySelectorAll("script, link[href]")];
  for (const element of resources) {
    assert.ok(
      policy.compareDocumentPosition(element) & document.defaultView.Node.DOCUMENT_POSITION_FOLLOWING,
      `${filename}: CSP must precede runtime resources`
    );
  }
  assert.equal(document.querySelector('meta[name="referrer"]')?.content, "no-referrer");
  for (const element of document.querySelectorAll("*")) {
    for (const name of element.getAttributeNames()) {
      assert.ok(!/^on/i.test(name), `${filename}: use event listeners, not inline event handlers`);
    }
  }
  const directives = new Map(policy.content.split(";").map((part) => {
    const [kind, ...values] = part.trim().split(/\s+/);
    return [kind, values];
  }).filter(([kind]) => kind));
  const expect = (name, values) => assert.deepEqual(directives.get(name), values, `${filename}: ${name}`);
  for (const key of ["default-src", "base-uri", "object-src", "form-action"]) {
    expect(key, ["'none'"]);
  }
  for (const key of ["style-src", "font-src", "img-src"]) {
    expect(key, ["'self'"]);
  }
  // frame-ancestors in a meta policy is ignored by browsers. It must instead
  // be delivered as a production HTTP header (a separate launch gate).
  assert.equal(directives.has("frame-ancestors"), false);
  return { document, policy, expect };
}

const main = inspectPage("index.html");
main.expect("script-src", ["'self'", "https://apis.google.com"]);
main.expect("script-src-attr", ["'none'"]);
// Current charts render numeric style attributes. Restrict this exception to
// style attributes rather than permitting inline scripts or style elements.
main.expect("style-src-attr", ["'unsafe-inline'"]);
main.expect("connect-src", [
  "'self'",
  "https://yjmoonn.github.io/assettrail/",
  "https://identitytoolkit.googleapis.com",
  "https://securetoken.googleapis.com",
  "https://firestore.googleapis.com",
  "https://assettrail-6f676.firebaseapp.com",
  "https://us-central1-assettrail-6f676.cloudfunctions.net"
]);
main.expect("frame-src", ["https://assettrail-6f676.firebaseapp.com", "https://accounts.google.com"]);
main.expect("worker-src", ["'none'"]);
main.expect("manifest-src", ["'none'"]);
for (const script of main.document.scripts) {
  assert.ok(script.getAttribute("src"), "main page scripts must have an external source file");
  assert.doesNotMatch(script.getAttribute("src"), /^(?:[a-z]+:|\/\/)/i, "main page scripts must be same-origin");
  assert.equal(script.textContent.trim(), "");
}
const app = read("app.js");
assert.doesNotMatch(app, /\bimport\(["']https?:\/\//, "runtime SDK modules must not be imported from a remote CDN");
const sdkImports = [...app.matchAll(/import\("(\.\/assets\/firebase-v12\.19\.0\/firebase-[^"]+\.js)"\)/g)]
  .map((match) => match[1]);
assert.deepEqual(sdkImports.sort(), ["app", "auth", "firestore", "functions", "app-check"]
  .map((name) => `./assets/firebase-v12.19.0/firebase-${name}.js`).sort());

const privacy = inspectPage("privacy.html");
privacy.expect("script-src", ["'none'"]);
assert.equal(privacy.document.querySelectorAll("script, form, iframe").length, 0);
assert.match(privacy.document.title, /공개 전 초안/);
assert.equal(privacy.document.querySelector('meta[name="robots"]')?.content, "noindex, nofollow");
assert.match(privacy.document.body.textContent, /연락처는 미확정/);
assert.match(privacy.document.body.textContent, /확정된 보존기간/);
assert.match(privacy.document.body.textContent, /외부 사용자를 모집하지 않습니다/);
assert.ok(privacy.document.querySelector('a[href="./index.html#settings"]'));
for (const element of privacy.document.querySelectorAll("[src], [href]")) {
  const source = element.getAttribute("src") || element.getAttribute("href");
  assert.doesNotMatch(source, /^(?:[a-z]+:|\/\/)/i, "privacy page has no external resources or links");
}

const styles = read("styles.css");
assert.doesNotMatch(styles, /(?:@import|url\()\s*["']?(?:https?:)?\/\//i, "styles must load no external dependencies");
assert.match(styles, /url\("\.\/assets\/pretendard-v1\.3\.9\/PretendardVariable\.woff2"\)/);
const font = readFileSync("assets/pretendard-v1.3.9/PretendardVariable.woff2");
assert.equal(
  createHash("sha256").update(font).digest("hex"),
  "9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4",
  "checked-in Pretendard 1.3.9 must match the reviewed upstream font"
);
assert.match(read("assets/pretendard-v1.3.9/LICENSE.txt"), /SIL OPEN FONT LICENSE Version 1\.1/i);

console.log("Frontend security source checks passed.");
