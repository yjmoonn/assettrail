import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, writeBatch } from "firebase/firestore";

// This suite must never use the real Firebase project or a network emulator.
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^(?:127\.0\.0\.1|localhost|\[::1\]):[0-9]+$/);
const PROJECT_ID = "demo-assettrail-security";
const DATA_PATH = "users/alice/financeData/primary";
const LEDGER_EVENT_PATH = `${DATA_PATH}/ledgers/ledger-1/events/event-1`;
const LEDGER_BACKUP_PATH = `${DATA_PATH}/backups/schema-v4-revision-1`;
const HISTORY_ID = "history-1";
const HISTORY_CHUNK_ID = "performance:2026-05";
const HISTORY_CHUNK_PATH = `${DATA_PATH}/histories/${HISTORY_ID}/chunks/${HISTORY_CHUNK_ID}`;
const INACTIVE_HISTORY_ID = "history-old";
const INACTIVE_HISTORY_CHUNK_PATH = `${DATA_PATH}/histories/${INACTIVE_HISTORY_ID}/chunks/${HISTORY_CHUNK_ID}`;
const ANALYSIS_PATH = "users/alice/analysisRuns/run-1";
const ANALYSIS_PREFERENCES_PATH = "users/alice/analysisPreferences/primary";
const ANALYSIS_ENTITLEMENT_PATH = "users/alice/analysisEntitlements/primary";
const ANALYSIS_USAGE_PATH = "users/alice/analysisUsage/2026-07";
const ISO_DATE = "2026-05-19T00:00:00.000Z";

function historyChunkPayload({
  historyId = HISTORY_ID,
  chunkId = HISTORY_CHUNK_ID,
  kind = "PERFORMANCE",
  bucket = "2026-05",
  items = [{ id: "performance-2026-05-19", date: "2026-05-19" }],
  itemCount = items.length,
  digest = `history-chunk-v1:${"a".repeat(64)}`,
  updatedAt = ISO_DATE,
  ...extra
} = {}) {
  return {
    schemaVersion: "assettrail.history-chunk.v1",
    historyId,
    chunkId,
    kind,
    bucket,
    items,
    itemCount,
    updatedAt,
    digest,
    ...extra
  };
}

const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    rules: readFileSync("firestore.rules", "utf8")
  }
});

try {
  await testEnv.clearFirestore();

  const aliceDb = testEnv.authenticatedContext("alice", {
    email: "alice@example.com"
  }).firestore();
  const bobDb = testEnv.authenticatedContext("bob", {
    email: "bob@example.com"
  }).firestore();
  const guestDb = testEnv.unauthenticatedContext().firestore();

  const aliceDoc = doc(aliceDb, DATA_PATH);
  const bobViewOfAliceDoc = doc(bobDb, DATA_PATH);
  const guestViewOfAliceDoc = doc(guestDb, DATA_PATH);
  const aliceLedgerEvent = doc(aliceDb, LEDGER_EVENT_PATH);
  const bobViewOfAliceLedgerEvent = doc(bobDb, LEDGER_EVENT_PATH);
  const guestViewOfAliceLedgerEvent = doc(guestDb, LEDGER_EVENT_PATH);
  const aliceLedgerBackup = doc(aliceDb, LEDGER_BACKUP_PATH);
  const aliceHistoryChunk = doc(aliceDb, HISTORY_CHUNK_PATH);
  const bobViewOfAliceHistoryChunk = doc(bobDb, HISTORY_CHUNK_PATH);
  const guestViewOfAliceHistoryChunk = doc(guestDb, HISTORY_CHUNK_PATH);
  const aliceInactiveHistoryChunk = doc(aliceDb, INACTIVE_HISTORY_CHUNK_PATH);
  const bobViewOfAliceInactiveHistoryChunk = doc(bobDb, INACTIVE_HISTORY_CHUNK_PATH);
  const guestViewOfAliceInactiveHistoryChunk = doc(guestDb, INACTIVE_HISTORY_CHUNK_PATH);
  const unexpectedHistoryManifest = doc(aliceDb, `${DATA_PATH}/histories/${HISTORY_ID}`);
  const unexpectedHistoryPath = doc(aliceDb, `${DATA_PATH}/histories/${HISTORY_ID}/unexpected/document`);
  const unexpectedDirectHistoryChunk = doc(aliceDb, `${DATA_PATH}/historyChunks/${HISTORY_CHUNK_ID}`);
  const unexpectedDirectEvent = doc(aliceDb, `${DATA_PATH}/events/event-1`);
  const aliceAnalysisDoc = doc(aliceDb, ANALYSIS_PATH);
  const bobViewOfAliceAnalysisDoc = doc(bobDb, ANALYSIS_PATH);
  const aliceAnalysisPreferences = doc(aliceDb, ANALYSIS_PREFERENCES_PATH);
  const bobViewOfAliceAnalysisPreferences = doc(bobDb, ANALYSIS_PREFERENCES_PATH);
  const aliceAnalysisEntitlement = doc(aliceDb, ANALYSIS_ENTITLEMENT_PATH);
  const aliceAnalysisUsage = doc(aliceDb, ANALYSIS_USAGE_PATH);
  const unexpectedFinanceDoc = doc(aliceDb, "users/alice/financeData/secondary");
  const unexpectedAlicePath = doc(aliceDb, "users/alice/unexpected/document");
  const alicePriceRequest = doc(aliceDb, "priceRequests/alice");
  const bobViewOfAlicePriceRequest = doc(bobDb, "priceRequests/alice");
  const guestViewOfAlicePriceRequest = doc(guestDb, "priceRequests/alice");
  const legacyPriceRequest = doc(aliceDb, "priceRequests/us");
  const nestedPriceRequest = doc(aliceDb, "priceRequests/alice/history/latest");

  await assertSucceeds(
    setDoc(aliceDoc, {
      assets: [],
      snapshots: [],
      retirement: {
        currentAge: 35,
        retireAge: 55,
        lifeAge: 90
      },
      updatedAt: ISO_DATE
    })
  );

  // New primary documents support the historical flat formats as well as
  // current v11 data. Validate envelope limits, not arbitrary nested legacy
  // values, which remain available for migration and backup.
  const primaryFixture = {
    schemaVersion: 11, assets: [], decisionProfiles: [], watchlist: [], realizedTrades: [],
    tradeJournalEntries: [], ledgerMeta: { activeLedgerId: "ledger-1", eventCount: 1 },
    snapshots: [], performanceObservations: [], meta: {},
    portfolioTargets: {}, policyProfile: {}, contributionPlan: {},
    retirementScenarios: [], retirement: {}, revision: 1, updatedAt: ISO_DATE
  };
  await assertSucceeds(setDoc(aliceDoc, primaryFixture));
  await assertFails(setDoc(aliceDoc, { ...primaryFixture, assets: {} }));
  await assertFails(setDoc(aliceDoc, { ...primaryFixture, assets: Array(2001).fill(null) }));
  await assertFails(setDoc(aliceDoc, { ...primaryFixture, revision: -1 }));
  await assertFails(setDoc(aliceDoc, { ...primaryFixture, unexpected: true }));
  await assertFails(setDoc(aliceDoc, { ...primaryFixture, ledgerMeta: { eventCount: 50001 } }));

  const snapshot = await assertSucceeds(getDoc(aliceDoc));
  assert.equal(snapshot.exists(), true);
  assert.deepEqual(snapshot.data().assets, []);

  await assertFails(getDoc(bobViewOfAliceDoc));
  await assertFails(setDoc(bobViewOfAliceDoc, { assets: ["blocked"] }));
  await assertFails(getDoc(guestViewOfAliceDoc));
  await assertFails(setDoc(guestViewOfAliceDoc, { assets: ["blocked"] }));
  await assertFails(setDoc(unexpectedFinanceDoc, { assets: [] }));
  await assertFails(setDoc(unexpectedAlicePath, { privateData: true }));
  await assertFails(getDoc(unexpectedAlicePath));

  const eventPayload = {
    eventId: "event-1",
    type: "DEPOSIT",
    accountId: "ACCOUNT:cash-1",
    cashAssetId: "cash-1",
    cashAccountId: "ACCOUNT:cash-1",
    tradeDate: "2026-08-05",
    settlementDate: "2026-08-05",
    amount: 1000,
    currency: "KRW",
    fxRate: 1
  };
  await assertSucceeds(setDoc(aliceLedgerEvent, eventPayload));
  const anotherEvent = doc(aliceDb, `${DATA_PATH}/ledgers/ledger-1/events/event-2`);
  const anotherEventPayload = { ...eventPayload, eventId: "event-2" };
  await assertFails(setDoc(anotherEvent, { ...anotherEventPayload, note: "x".repeat(10001) }));
  await assertFails(setDoc(anotherEvent, { ...anotherEventPayload, type: "UNSUPPORTED" }));
  await assertFails(setDoc(anotherEvent, { ...anotherEventPayload, amount: "1000" }));
  await assertSucceeds(setDoc(anotherEvent, { ...anotherEventPayload, sequence: 1, note: "합성 입금" }));
  assert.equal((await assertSucceeds(getDoc(aliceLedgerEvent))).data().eventId, "event-1");
  await assertSucceeds(setDoc(aliceLedgerEvent, eventPayload));
  await assertFails(setDoc(aliceLedgerEvent, { ...eventPayload, amount: 2000 }));
  await assertFails(deleteDoc(aliceLedgerEvent));
  await assertFails(getDoc(bobViewOfAliceLedgerEvent));
  await assertFails(setDoc(bobViewOfAliceLedgerEvent, eventPayload));
  await assertFails(getDoc(guestViewOfAliceLedgerEvent));
  await assertFails(setDoc(guestViewOfAliceLedgerEvent, eventPayload));
  await assertFails(setDoc(unexpectedDirectEvent, eventPayload));

  // The app uses up to 400 pending events in a write transaction. Verify the
  // same-owner marker check preserves a normal large atomic write batch.
  const batch = writeBatch(aliceDb);
  for (let index = 0; index < 400; index += 1) {
    const eventId = `batch-${index}`;
    batch.set(doc(aliceDb, `${DATA_PATH}/ledgers/ledger-2/events/${eventId}`), {
      ...eventPayload, eventId, sequence: index
    });
  }
  batch.set(aliceDoc, primaryFixture);
  await assertSucceeds(batch.commit());

  const backupPayload = { sourceSchemaVersion: 4, sourceRevision: 1, createdAt: ISO_DATE, state: { assets: [] } };
  await assertSucceeds(setDoc(aliceLedgerBackup, backupPayload));
  const additionalBackup = doc(aliceDb, `${DATA_PATH}/backups/conflict-v11-revision-2`);
  await assertFails(setDoc(additionalBackup, { ...backupPayload, state: [] }));
  await assertFails(setDoc(additionalBackup, { ...backupPayload, reason: "UNKNOWN" }));
  await assertSucceeds(setDoc(additionalBackup, {
    sourceSchemaVersion: 11, sourceRevision: 2, createdAt: ISO_DATE,
    reason: "FORCED_CONFLICT_UPLOAD", state: primaryFixture
  }));
  await assertSucceeds(getDoc(aliceLedgerBackup));
  await assertSucceeds(setDoc(aliceLedgerBackup, backupPayload));
  await assertFails(setDoc(aliceLedgerBackup, { ...backupPayload, sourceRevision: 2 }));
  await assertFails(deleteDoc(aliceLedgerBackup));

  const performanceChunk = historyChunkPayload();
  await assertSucceeds(setDoc(aliceHistoryChunk, performanceChunk));
  assert.equal(
    (await assertSucceeds(getDoc(aliceHistoryChunk))).data().chunkId,
    HISTORY_CHUNK_ID
  );
  const updatedPerformanceChunk = historyChunkPayload({
    items: [
      { id: "performance-2026-05-19", date: "2026-05-19" },
      { id: "performance-2026-05-20", date: "2026-05-20" }
    ],
    digest: `history-chunk-v1:${"b".repeat(64)}`,
    updatedAt: "2026-05-20T00:00:00.000Z"
  });
  await assertSucceeds(setDoc(aliceHistoryChunk, updatedPerformanceChunk));
  // Missing historyMeta fails closed, and the active generation can never be deleted.
  await assertFails(deleteDoc(aliceHistoryChunk));
  await assertSucceeds(setDoc(aliceDoc, {
    assets: [],
    snapshots: [],
    retirement: { currentAge: 35, retireAge: 55, lifeAge: 90 },
    historyMeta: {
      schemaVersion: "assettrail.history.v1",
      activeHistoryId: HISTORY_ID,
      snapshotCount: 0,
      performanceCount: 2,
      chunkCount: 1,
      contentFingerprint: `history-v1:${"d".repeat(64)}`,
      updatedAt: ISO_DATE
    },
    updatedAt: ISO_DATE
  }));
  await assertFails(deleteDoc(aliceHistoryChunk));

  const inactiveChunk = historyChunkPayload({ historyId: INACTIVE_HISTORY_ID });
  await assertSucceeds(setDoc(aliceInactiveHistoryChunk, inactiveChunk));
  await assertFails(deleteDoc(bobViewOfAliceInactiveHistoryChunk));
  await assertFails(deleteDoc(guestViewOfAliceInactiveHistoryChunk));
  await assertSucceeds(deleteDoc(aliceInactiveHistoryChunk));

  await assertFails(getDoc(bobViewOfAliceHistoryChunk));
  await assertFails(setDoc(bobViewOfAliceHistoryChunk, performanceChunk));
  await assertFails(getDoc(guestViewOfAliceHistoryChunk));
  await assertFails(setDoc(guestViewOfAliceHistoryChunk, performanceChunk));

  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ historyId: "history-other" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ chunkId: "performance:2026-06" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({
    schemaVersion: "assettrail.history-chunk.v2"
  })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ kind: "UNKNOWN" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ bucket: "2026-13" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ itemCount: 2 })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ digest: "history-chunk-v1:bad" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ updatedAt: "2026-05-20" })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({ unexpected: true })));
  const missingDigest = historyChunkPayload();
  delete missingDigest.digest;
  await assertFails(setDoc(aliceHistoryChunk, missingDigest));

  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({
    items: Array.from({ length: 32 }, (_, index) => ({ id: `performance-${index}` }))
  })));
  await assertSucceeds(setDoc(aliceHistoryChunk, historyChunkPayload({
    kind: "SNAPSHOT",
    items: Array.from({ length: 50 }, (_, index) => ({ id: `snapshot-${index}` })),
    digest: `history-chunk-v1:${"c".repeat(64)}`
  })));
  await assertFails(setDoc(aliceHistoryChunk, historyChunkPayload({
    kind: "SNAPSHOT",
    items: Array.from({ length: 51 }, (_, index) => ({ id: `snapshot-${index}` }))
  })));

  await assertFails(setDoc(unexpectedHistoryManifest, { historyId: HISTORY_ID }));
  await assertFails(setDoc(unexpectedHistoryPath, performanceChunk));
  await assertFails(setDoc(unexpectedDirectHistoryChunk, performanceChunk));

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), ANALYSIS_PATH), {
      schemaVersion: "assettrail.analysis.v1",
      createdAt: ISO_DATE
    });
  });
  await assertSucceeds(getDoc(aliceAnalysisDoc));
  await assertFails(setDoc(aliceAnalysisDoc, { createdAt: "blocked" }));
  await assertFails(getDoc(bobViewOfAliceAnalysisDoc));
  await assertSucceeds(setDoc(aliceAnalysisPreferences, { primaryBenchmark: "SP500" }));
  await assertSucceeds(getDoc(aliceAnalysisPreferences));
  await assertFails(getDoc(bobViewOfAliceAnalysisPreferences));
  await assertFails(setDoc(bobViewOfAliceAnalysisPreferences, { primaryBenchmark: "KOSPI" }));
  await assertFails(getDoc(aliceAnalysisEntitlement));
  await assertFails(setDoc(aliceAnalysisEntitlement, { monthlyLimit: 999 }));
  await assertFails(getDoc(aliceAnalysisUsage));
  await assertFails(setDoc(aliceAnalysisUsage, { aiReportCount: 0 }));

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "priceRequests/alice"), {
      tickers: ["AAPL"],
      updatedAt: ISO_DATE
    });
    await setDoc(doc(context.firestore(), "priceRequests/us"), {
      tickers: ["TSLA"],
      updatedAt: ISO_DATE
    });
    await setDoc(doc(context.firestore(), "priceRequests/alice/history/latest"), {
      tickers: ["MSFT"],
      updatedAt: ISO_DATE
    });
  });

  await assertFails(getDoc(alicePriceRequest));
  await assertFails(getDoc(bobViewOfAlicePriceRequest));
  await assertFails(getDoc(guestViewOfAlicePriceRequest));
  await assertFails(getDoc(legacyPriceRequest));
  await assertFails(getDoc(nestedPriceRequest));
  await assertFails(setDoc(alicePriceRequest, { tickers: ["MSFT"], updatedAt: ISO_DATE }));
  await assertFails(deleteDoc(alicePriceRequest));
  await assertFails(deleteDoc(legacyPriceRequest));

  // An admin-only erasure marker closes the data boundary before deletion.
  // Simulate both the erasure-in-progress marker and a separate owner's normal state.
  const aliceMarker = doc(aliceDb, "accountErasures/alice");
  await assertFails(setDoc(aliceMarker, { state: "deleting" }));
  await assertFails(getDoc(aliceMarker));
  await assertFails(setDoc(doc(aliceDb, "users/alice/system/historicalPriceQuota"), { minuteCount: 0 }));
  await assertFails(getDoc(doc(aliceDb, "system/historicalPriceQuota")));
  await assertSucceeds(setDoc(doc(bobDb, "users/bob/financeData/primary"), primaryFixture));

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "accountErasures/alice"), { state: "deleting", leaseExpiresAtMs: 1 });
  });
  await assertFails(getDoc(aliceDoc));
  await assertFails(setDoc(aliceDoc, primaryFixture));
  await assertFails(deleteDoc(aliceDoc));
  await assertFails(getDoc(aliceLedgerEvent));
  await assertFails(setDoc(aliceLedgerEvent, eventPayload));
  await assertFails(getDoc(aliceLedgerBackup));
  await assertFails(setDoc(aliceLedgerBackup, backupPayload));
  await assertFails(getDoc(aliceHistoryChunk));
  await assertFails(setDoc(aliceHistoryChunk, performanceChunk));
  await assertFails(getDoc(aliceAnalysisPreferences));
  await assertFails(setDoc(aliceAnalysisPreferences, { primaryBenchmark: "SP500" }));
  await assertFails(getDoc(aliceAnalysisDoc));
  await assertFails(deleteDoc(aliceMarker));
  await assertSucceeds(getDoc(doc(bobDb, "users/bob/financeData/primary")));

  // Retain the existing owner's standalone primary-delete contract outside
  // account erasure. The callable handles recursive/account-wide deletion.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), "accountErasures/alice"));
  });
  await assertSucceeds(deleteDoc(aliceDoc));
} finally {
  await testEnv.cleanup();
}
