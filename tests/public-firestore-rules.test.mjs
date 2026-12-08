import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, writeBatch } from "firebase/firestore";
import { derivePublicRules } from "../scripts/prepare_public_rules.mjs";

// The generated external Rules are tested only against the loopback demo
// emulator, never the personal project or an actual external project.
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^(?:127\.0\.0\.1|localhost|\[::1\]):[0-9]+$/);
const testEnv = await initializeTestEnvironment({
  projectId: "demo-assettrail-security",
  firestore: { rules: derivePublicRules(readFileSync("firestore.rules", "utf8")) }
});
const policyPath = "system/publicAccessPolicy";
const memberPath = (uid) => `users/${uid}/privateAccess/primary`;
const primaryPath = (uid) => `users/${uid}/financeData/primary`;
const state = { schemaVersion: 11, assets: [], retirement: {}, revision: 1 };
const event = {
  type: "DEPOSIT", accountId: "ACCOUNT:cash-1", cashAssetId: "cash-1",
  cashAccountId: "ACCOUNT:cash-1", tradeDate: "2026-12-01",
  settlementDate: "2026-12-01", amount: 1000, currency: "KRW", fxRate: 1
};

async function adminSet(path, data) {
  await testEnv.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), path), data));
}

try {
  await testEnv.clearFirestore();
  const alice = testEnv.authenticatedContext("alice").firestore();
  const bob = testEnv.authenticatedContext("bob").firestore();
  const guest = testEnv.unauthenticatedContext().firestore();
  const alicePrimary = doc(alice, primaryPath("alice"));
  const bobPrimary = doc(bob, primaryPath("bob"));

  // No policy is a deliberate closed state for both new/existing accounts.
  await adminSet(primaryPath("alice"), state);
  await assertFails(getDoc(alicePrimary));
  await assertFails(setDoc(alicePrimary, state));
  await adminSet(policyPath, { mode: "UNKNOWN" });
  await assertFails(getDoc(alicePrimary));

  // Admin enrollment unlocks the existing owner-scoped writes and reads.
  await adminSet(policyPath, { mode: "PILOT" });
  await adminSet(memberPath("alice"), { enabled: true });
  await assertSucceeds(getDoc(alicePrimary));
  await assertSucceeds(setDoc(alicePrimary, state));
  await assertFails(setDoc(bobPrimary, state)); // Not enrolled.
  await assertFails(getDoc(doc(bob, primaryPath("alice"))));
  await assertFails(getDoc(doc(guest, primaryPath("alice"))));
  await assertFails(getDoc(doc(alice, policyPath)));
  await assertFails(setDoc(doc(alice, policyPath), { mode: "OPEN" }));
  await assertFails(getDoc(doc(alice, memberPath("alice"))));
  await assertFails(setDoc(doc(alice, memberPath("alice")), { enabled: true }));
  await assertFails(setDoc(doc(bob, memberPath("bob")), { enabled: true }));

  // Existing multi-document writes remain compatible with the new rule lookups.
  const batch = writeBatch(alice);
  for (let n = 0; n < 400; n++) {
    const eventId = `fixture-${n}`;
    batch.set(doc(alice, `${primaryPath("alice")}/ledgers/ledger-1/events/${eventId}`), {
      ...event, eventId, sequence: n
    });
  }
  batch.set(alicePrimary, { ...state, revision: 2 });
  await assertSucceeds(batch.commit());

  // A normal admin revocation immediately closes the owner boundary.
  await adminSet(memberPath("alice"), { enabled: false });
  await assertFails(getDoc(alicePrimary));
  await assertFails(setDoc(alicePrimary, state));
  await assertFails(deleteDoc(alicePrimary));
  await adminSet(memberPath("alice"), { enabled: true });
  await assertSucceeds(getDoc(alicePrimary));

  // OPEN is a different explicit operator decision, not a fallback default.
  await adminSet(policyPath, { mode: "OPEN" });
  await assertSucceeds(setDoc(bobPrimary, state));
  await assertSucceeds(getDoc(bobPrimary));
  await assertFails(getDoc(doc(bob, primaryPath("alice"))));
  await adminSet("accountErasures/alice", { state: "deleting" });
  await assertFails(getDoc(alicePrimary));
  await assertFails(setDoc(alicePrimary, state));
  await assertSucceeds(getDoc(bobPrimary));

  // Removing the public policy closes data access, irrespective of membership.
  await testEnv.withSecurityRulesDisabled((context) => deleteDoc(doc(context.firestore(), policyPath)));
  await assertFails(getDoc(bobPrimary));
  console.log("Generated external Rules: PILOT enrollment, normal batch, revocation, explicit OPEN and erasure lock passed.");
} finally {
  await testEnv.cleanup();
}
