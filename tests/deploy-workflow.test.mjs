import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/deploy-pages.yml", import.meta.url), "utf8");

assert.match(workflow, /- cron: "40 6 \* \* 1-5"/);
assert.match(workflow, /github\.event_name != 'schedule'[\s\S]*?inputs\.generate_prices == false/);
assert.match(workflow, /needs\.test\.result == 'success' \|\| needs\.test\.result == 'skipped'/);
assert.match(workflow, /for attempt in 1 2 3; do[\s\S]*?python scripts\/generate_prices\.py[\s\S]*?sleep 30/);
assert.match(workflow, /if: steps\.price_mode\.outputs\.generate == 'true'[\s\S]*?name: Generate prices/);
assert.match(workflow, /github\.event_name != 'pull_request'/);

console.log("Deploy workflow scheduling, retries, and CI gates passed.");

assert.match(workflow, /20 1,2 \* \* 2-6/);
assert.ok(workflow.indexOf("Load previous valid prices") < workflow.indexOf("name: Generate prices"));
// A rerun must select only its own uploaded artifact. Give the artifact
// listing time to become visible before Pages queries it.
assert.match(workflow, /name: Upload static site[\s\S]*?name: github-pages-\$\{\{ github\.run_attempt \}\}[\s\S]*?name: Allow Pages artifact registration\s*\n\s*run: sleep 15[\s\S]*?name: Deploy[\s\S]*?artifact_name: github-pages-\$\{\{ github\.run_attempt \}\}/);
