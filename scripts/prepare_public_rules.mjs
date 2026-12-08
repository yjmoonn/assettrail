import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const BASE_RULES = fileURLToPath(new URL("../firestore.rules", import.meta.url));

// Deliberately require the precise existing ownership/erasure check. If the
// base rules change, refuse to generate until this integration is reviewed;
// never silently omit either the original boundary or the enrollment gate.
const OWNERSHIP_GATE = `    function signedInAs(userId) {
      return request.auth != null && request.auth.uid == userId
        && !exists(/databases/$(database)/documents/accountErasures/$(userId));
    }`;

const EXTERNAL_GATE = `    // External project's admin-only enrollment policy; absent/unknown denies.
    function publicAccountAllowed(userId) {
      return exists(/databases/$(database)/documents/system/publicAccessPolicy)
        && (
          get(/databases/$(database)/documents/system/publicAccessPolicy).data.get('mode', '') == 'OPEN'
          || (
            get(/databases/$(database)/documents/system/publicAccessPolicy).data.get('mode', '') == 'PILOT'
            && exists(/databases/$(database)/documents/users/$(userId)/privateAccess/primary)
            && get(/databases/$(database)/documents/users/$(userId)/privateAccess/primary).data.get('enabled', false) == true
          )
        );
    }

    function signedInAs(userId) {
      return request.auth != null && request.auth.uid == userId
        && !exists(/databases/$(database)/documents/accountErasures/$(userId))
        && publicAccountAllowed(userId);
    }

    // Only an administrator may enroll users or change the public policy.
    match /users/{userId}/privateAccess/{document=**} {
      allow read, write: if false;
    }`;

function hasOnlyOwnerScopedAllows(rules) {
  // All existing affirmative allow statements begin with signedInAs(userId).
  // Keep future independent allow branches from silently bypassing the gate.
  // This is a conservative generation guard, not a Rules parser or proof.
  const clauses = [...rules.matchAll(/^\s*allow\s+[^:;]+:\s*if\s+([^;]+);/gm)];
  const allowLines = [...rules.matchAll(/^\s*allow\b/gm)];
  return clauses.length > 0 && clauses.length === allowLines.length
    && clauses.every(([, condition]) => {
      const expression = condition.trim();
      return expression === "false"
        || (/^signedInAs\(userId\)(?:\s*$|\s*&&)/.test(expression) && !expression.includes("||"));
    });
}

export function derivePublicRules(baseRules) {
  if (typeof baseRules !== "string"
      || !hasOnlyOwnerScopedAllows(baseRules)
      || baseRules.split(OWNERSHIP_GATE).length !== 2
      || baseRules.includes("publicAccountAllowed")
      || baseRules.includes("match /users/{userId}/privateAccess/")
      || !baseRules.includes("match /system/{document=**} {\n      allow read, write: if false;\n    }")) {
    throw new Error("Base Firestore ownership/erasure policy changed. Review the external enrollment gate before generation.");
  }
  return baseRules.replace(OWNERSHIP_GATE, EXTERNAL_GATE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--output" || !args[1]) {
    console.error("Usage: node scripts/prepare_public_rules.mjs --output <new rules file>");
    process.exitCode = 1;
  } else {
    // Exclusive creation: never overwrite the personal project's Rules or
    // a previously prepared artifact. This script performs no deployment.
    writeFileSync(resolve(args[1]), derivePublicRules(readFileSync(BASE_RULES, "utf8")), { flag: "wx" });
    console.log("Generated external, default-deny Firestore Rules.");
  }
}
