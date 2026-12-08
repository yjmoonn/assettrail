// Launch the *actual* Auth, Firestore and Functions emulators in a disposable
// demo project and an isolated temp directory. No project credentials are used.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { derivePublicRules } from "../scripts/prepare_public_rules.mjs";
import { buildStagingSite } from "../scripts/prepare_static_site.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const project = "demo-assettrail-public-e2e";
const temp = await mkdtemp(join(tmpdir(), "assettrail-emulator-e2e-"));

async function reserveLocalPorts(count) {
  const servers = [];
  try {
    for (let i = 0; i < count; i += 1) {
      const server = createServer();
      servers.push(server);
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
    }
    return servers.map((server) => server.address().port);
  } finally {
    await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  }
}

try {
  const site = await buildStagingSite({
    destination: join(temp, "staging-site"),
    firebaseConfig: {
      apiKey: "AIza" + "x".repeat(35),
      authDomain: `${project}.firebaseapp.com`,
      projectId: project,
      appId: "1:123456789:web:deadbeef"
    }
  });
  const [authPort, firestorePort, functionsPort, hubPort, loggingPort, websocketPort] = await reserveLocalPorts(6);
  const functionsDir = join(temp, "functions");
  await mkdir(functionsDir);
  for (const file of ["index.js", "historical-prices.js", "security-controls.js", "package.json", "package-lock.json"]) {
    await cp(join(root, "functions", file), join(functionsDir, file), { recursive: true });
  }
  await symlink(join(root, "functions", "node_modules"), join(functionsDir, "node_modules"), "dir");
  await writeFile(join(temp, "firestore.rules"), derivePublicRules(await readFile(join(root, "firestore.rules"), "utf8")));
  // Dummy local-only values for the server's unrelated price-refresh function.
  // The integration does not invoke any price-provider or GitHub dispatch API.
  await writeFile(join(functionsDir, ".secret.local"), "ASSETTRAIL_GITHUB_TOKEN=unused-emulator-placeholder\n", { mode: 0o600 });
  await writeFile(join(functionsDir, ".env.local"), "ASSETTRAIL_PRICE_REFRESH_UID=unused-emulator-only-uid\n", { mode: 0o600 });
  await writeFile(join(temp, "firebase.json"), JSON.stringify({
    functions: { source: "functions" },
    firestore: { rules: "firestore.rules" },
    emulators: {
      auth: { host: "127.0.0.1", port: authPort },
      firestore: { host: "127.0.0.1", port: firestorePort, websocketPort },
      functions: { host: "127.0.0.1", port: functionsPort },
      hub: { host: "127.0.0.1", port: hubPort },
      logging: { host: "127.0.0.1", port: loggingPort },
      ui: { enabled: false },
      singleProjectMode: true
    }
  }, null, 2));

  const env = { ...process.env };
  for (const key of [
    "GOOGLE_APPLICATION_CREDENTIALS", "FIREBASE_TOKEN", "GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT",
    "FIREBASE_CONFIG", "FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_EMULATOR_HUB"
  ]) delete env[key];
  Object.assign(env, {
    CI: "true",
    FIREBASE_CLI_DISABLE_TELEMETRY: "true",
    METADATA_SERVER_DETECTION: "none",
    CLOUDSDK_CONFIG: join(temp, "gcloud"),
    ASSETTRAIL_EMULATOR_PROJECT: project,
    ASSETTRAIL_EMULATOR_SITE_DIR: site.publicDir,
    ASSETTRAIL_EMULATOR_FUNCTIONS_HOST: `127.0.0.1:${functionsPort}`
  });
  const cli = join(root, "node_modules/firebase-tools/lib/bin/firebase.js");
  const script = join(root, "tests/app-firebase-emulator.test.mjs");
  const command = [process.execPath, script].map((arg) => JSON.stringify(arg)).join(" ");
  const child = spawn(process.execPath, [
    cli, "emulators:exec", "--project", project, "--config", join(temp, "firebase.json"),
    "--only", "auth,firestore,functions", "--non-interactive", command
  ], { cwd: temp, env, stdio: "inherit" });
  const code = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (exitCode, signal) => resolve(exitCode ?? (signal ? 1 : 0)));
  });
  assert.equal(code, 0, "isolated emulator integration exit code");
} finally {
  await rm(temp, { recursive: true, force: true });
}
