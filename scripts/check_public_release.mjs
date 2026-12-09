import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// An evidence checklist is an additional fail-closed release guard, not a
// substitute for a human/authorized operator's actual read-only inspection.
export const PUBLIC_RELEASE_CHECKS = Object.freeze([
  'separateFirebaseProject', 'requiredChecksSucceeded', 'dependenciesReviewed',
  'serverRulesAndFunctionsVerified', 'googleSignInAndSyncVerified',
  'syntheticAccountDeletionVerified', 'backupRestoreVerified',
  'actualHostingHeadersVerified', 'marketFeedVerified', 'appCheckVerified',
  'leastPrivilegeAdminVerified', 'budgetAndUsageAlertsVerified',
  'privateSupportContactVerified', 'privacyPolicyReviewed',
  'deletionAndRetentionSettingsVerified', 'pilotAccessControlVerified',
  'incidentResponseAndRollbackVerified'
]);

const PERSONAL_PROJECT = JSON.parse(readFileSync(new URL('../.firebaserc', import.meta.url), 'utf8')).projects.default;
const PERSONAL_ORIGIN = 'https://yjmoonn.github.io';
const MAX_EVIDENCE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const present = (value) => typeof value === 'string' && value.trim().length > 0;
const plainText = (value, max = 500) => present(value) && value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

function validEvidenceDate(value, now) {
  if (!present(value) || !/^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= now + 60_000 && now - time <= MAX_EVIDENCE_AGE_MS;
}

function validOrigin(value) {
  if (!present(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.origin === value && url.origin !== PERSONAL_ORIGIN
      && !['localhost', '127.0.0.1'].includes(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

function validSupportEmail(value) {
  return plainText(value, 254) && /^[A-Za-z0-9._+\-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value)
    && !/(?:@example\.|\.invalid$|\.test$|\.local$|noreply)/i.test(value);
}

export function validatePublicReleaseEvidence(evidence, { expectedRevision, targetProjectId, now = Date.now(), mode = 'pilot' } = {}) {
  const errors = [];
  if (!isObject(evidence) || evidence.schemaVersion !== 1) return { ok: false, errors: ['evidence.schemaVersion'] };
  if (!['pilot', 'general'].includes(mode) || evidence.mode !== mode) errors.push('mode');
  const target = evidence.target || {};
  if (!/^[a-f0-9]{40}$/.test(expectedRevision || '') || target.revision !== expectedRevision) errors.push('target.revision');
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(target.projectId || '') || target.projectId === PERSONAL_PROJECT
      || !targetProjectId || target.projectId !== targetProjectId || /^demo-/.test(target.projectId || '')) errors.push('target.projectId');
  if (!validOrigin(target.hostingOrigin)) errors.push('target.hostingOrigin');
  const operator = evidence.operator || {};
  if (!plainText(operator.publicName, 150)) errors.push('operator.publicName');
  if (!validSupportEmail(operator.contactEmail)) errors.push('operator.contactEmail');
  const privacy = evidence.privacy || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(privacy.effectiveDate || '') || !Number.isFinite(Date.parse(privacy.effectiveDate))
      || new Date(privacy.effectiveDate).toISOString().slice(0, 10) !== privacy.effectiveDate
      || Date.parse(privacy.effectiveDate) > now) errors.push('privacy.effectiveDate');
  // Chosen initial retention limits: app-created backup records remain until
  // account erasure; separate operating backups and application logs <=30 days.
  // Provider-mandated audit retention must be disclosed separately, not hidden.
  if (!integer(privacy.serviceBackupDays, 0, 30)) errors.push('privacy.serviceBackupDays');
  if (!integer(privacy.applicationLogDays, 1, 30)) errors.push('privacy.applicationLogDays');
  if (!plainText(privacy.requiredAuditRetention, 800)) errors.push('privacy.requiredAuditRetention');
  if (!plainText(privacy.firestoreRegion, 120)) errors.push('privacy.firestoreRegion');
  if (!plainText(privacy.functionsRegion, 120)) errors.push('privacy.functionsRegion');
  if (!Array.isArray(privacy.processors) || privacy.processors.length < 2 || privacy.processors.length > 20
      || privacy.processors.some((p) => !isObject(p) || !plainText(p.name, 150) || !plainText(p.purpose, 500)
        || !plainText(p.data, 500) || !plainText(p.processingRegions, 500))) errors.push('privacy.processors');
  const budget = evidence.budget || {};
  if (!['KRW', 'USD'].includes(budget.currency) || !Number.isFinite(budget.monthlyAlertAmount) || budget.monthlyAlertAmount <= 0) errors.push('budget.monthlyAlert');
  const checks = isObject(evidence.checks) ? evidence.checks : {};
  for (const name of PUBLIC_RELEASE_CHECKS) {
    const check = checks[name];
    if (!isObject(check) || check.passed !== true || !validEvidenceDate(check.verifiedAt, now)
      || !plainText(check.evidence, 1000)) errors.push(`checks.${name}`);
  }
  if (mode === 'general') {
    const check = checks.pilotObservationCompleted;
    if (!isObject(check) || check.passed !== true || !validEvidenceDate(check.verifiedAt, now)
        || !plainText(check.evidence, 1000) || !integer(evidence.pilotObservationDays, 7, 365)) errors.push('checks.pilotObservationCompleted');
  }
  return { ok: errors.length === 0, errors };
}

export function currentRevision() {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).trim();
}

export function cleanReleaseRevision() {
  // A checked revision is not the same thing as modified working-tree files.
  const status = execFileSync('git', ['status', '--porcelain', '--untracked-files=normal'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8'
  }).trim();
  if (status) throw new Error('External release blocked: source checkout is not the reviewed clean revision.');
  return currentRevision();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [evidencePath, projectId, mode = 'pilot'] = process.argv.slice(2);
  if (!evidencePath || !projectId) {
    console.error('Usage: node scripts/check_public_release.mjs <private evidence JSON> <external project ID> [pilot|general]');
    process.exitCode = 1;
  } else {
    try {
      const result = validatePublicReleaseEvidence(JSON.parse(readFileSync(evidencePath, 'utf8')), {
        expectedRevision: currentRevision(), targetProjectId: projectId, mode
      });
      if (!result.ok) {
        console.error('External release blocked; unverified or invalid evidence:');
        for (const field of result.errors) console.error(`- ${field}`);
        process.exitCode = 1;
      } else console.log('Evidence format and release conditions passed; authorized operator verification is still required.');
    } catch { console.error('External release blocked; evidence could not be read or validated.'); process.exitCode = 1; }
  }
}
