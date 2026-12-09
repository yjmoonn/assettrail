import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseDocument } from "yaml";

const workflow = await readFile(new URL("../.github/workflows/deploy-pages.yml", import.meta.url), "utf8");
const parsedWorkflow = parseDocument(workflow, { version: "1.2", uniqueKeys: true });
assert.deepEqual(parsedWorkflow.errors, [], "workflow must parse as valid YAML");
const workflowConfig = parsedWorkflow.toJS();
assert.ok(workflowConfig.on.pull_request && workflowConfig.jobs.test && workflowConfig.jobs.deploy);

assert.match(workflow, /- cron: "40 6 \* \* 1-5"/);
assert.match(workflow, /github\.event_name != 'schedule'[\s\S]*?inputs\.generate_prices == false/);
assert.match(workflow, /needs\.test\.result == 'success' \|\| needs\.test\.result == 'skipped'/);
assert.match(workflow, /for attempt in 1 2 3; do[\s\S]*?python scripts\/generate_prices\.py[\s\S]*?sleep 30/);
assert.match(workflow, /if: steps\.price_mode\.outputs\.generate == 'true'[\s\S]*?name: Generate prices/);
assert.match(workflow, /github\.event_name != 'pull_request'/);

assert.match(workflow, /20 1,2 \* \* 2-6/);
assert.ok(workflow.indexOf("Load previous valid prices") < workflow.indexOf("name: Generate prices"));
// A rerun must select only its own uploaded artifact. Give the artifact
// listing time to become visible before Pages queries it.
assert.match(workflow, /name: Upload static site[\s\S]*?name: github-pages-\$\{\{ github\.run_attempt \}\}[\s\S]*?name: Allow Pages artifact registration\s*\n\s*run: sleep 15[\s\S]*?name: Deploy[\s\S]*?artifact_name: github-pages-\$\{\{ github\.run_attempt \}\}/);


const dependencyAudit = workflow.slice(
  workflow.indexOf("  dependency-audit:"),
  workflow.indexOf("\n  test:", workflow.indexOf("  dependency-audit:")),
);
assert.match(dependencyAudit, /run: npm audit --package-lock-only --audit-level=high\s*\n/);
assert.match(dependencyAudit, /run: npm audit --prefix functions --package-lock-only --audit-level=high\s*\n/);
assert.match(dependencyAudit, /run: python -m pip_audit --requirement requirements\.txt --require-hashes --strict --disable-pip\s*\n/);
assert.ok(workflowConfig.jobs["dependency-audit"].steps.some((step) => step.run === "python -m pip install --require-hashes --only-binary=:all: -r requirements-audit.txt"));
assert.match(dependencyAudit, /run: python -m pip_audit --requirement requirements-audit\.txt --require-hashes --strict --disable-pip\s*\n/);
assert.doesNotMatch(dependencyAudit, /^\s*(?:if|continue-on-error):|\|\|/m);
assert.match(workflow, /needs: \[test, dependency-audit\]/);
assert.match(workflow, /test:\n    needs: dependency-audit\n    if: >-\n      always\(\) &&/);
assert.match(workflow, /name: Require dependency audit\s*\n\s*if: needs\.dependency-audit\.result != 'success'\s*\n\s*run: exit 1/);
assert.match(workflow, /needs\.dependency-audit\.result == 'success' &&/);
assert.equal(["test", "deploy"].filter((job) => workflowConfig.jobs[job].steps.some((step) => step.run === "python -m pip install --require-hashes --only-binary=:all: -r requirements.txt")).length, 2);

// All third-party Actions must use an immutable commit SHA.
const actions = [...workflow.matchAll(/^\s*uses:\s*(\S+)/gm)].map(([, action]) => action);
assert.ok(actions.length > 0);
assert.ok(actions.every((action) => /@[0-9a-f]{40}$/.test(action)));

// Explicit static assets only; preserve intended paths for nested vendor assets.
const manifest = workflow.match(/STATIC_SITE_FILES: >-\n([\s\S]*?)\njobs:/)?.[1] || "";
for (const file of [
  "privacy.html",
  "privacy.css",
  "account-erasure-engine.js",
  "assets/pretendard-v1.3.9/PretendardVariable.woff2",
  "assets/pretendard-v1.3.9/LICENSE.txt",
  ...["firebase-app.js", "firebase-app-check.js", "firebase-auth.js", "firebase-firestore.js", "firebase-functions.js", "LICENSE.txt", "manifest.json"].map((file) => `assets/firebase-v12.19.0/${file}`),
]) {
  assert.ok(manifest.trim().split(/\s+/).includes(file), `Missing static asset: ${file}`);
}
assert.equal([...workflow.matchAll(/cp --parents \$STATIC_SITE_FILES _site\//g)].length, 2);
assert.match(workflow, /npm run test:account-erasure/);
assert.match(workflow, /npm run test:backend-security/);
assert.match(workflow, /npm run test:frontend-security/);
assert.match(workflow, /npm run test:vendor-sdk\s*\n/);
assert.match(workflow, /npm run test:vendor-sdk-browser/);
assert.ok(workflowConfig.jobs.test.steps.some((step) => step.run === "npm ci --prefix functions"));
assert.match(workflow, /npm run test:hosting-static/);
assert.match(workflow, /npm run test:public-release/);
assert.match(workflow, /npm run test:hosting-emulator/);
assert.match(workflow, /npm run test:external-emulator/);
// A direct dependency edit without regenerating its hash lock cannot silently pass.
for (const stem of ["requirements", "requirements-audit"]) {
  const direct = await readFile(new URL(`../${stem}.in`, import.meta.url), "utf8");
  const locked = await readFile(new URL(`../${stem}.txt`, import.meta.url), "utf8");
  const pins = new Set([...locked.matchAll(/^([^#\s][^\s=]*==[^\s;]+) \\$/gm)].map(([, pin]) => pin));
  const directPins = direct.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
  for (const pin of directPins) assert.ok(pins.has(pin), `${stem}.txt missing direct dependency lock: ${pin}`);
  assert.match(locked, /--hash=sha256:[0-9a-f]{64}/);
}
console.log("Deploy workflow scheduling, retries, immutable actions, security audit gates, hashed locks, and explicit assets passed.");
