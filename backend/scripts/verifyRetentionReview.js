import { resolve } from 'node:path';
import { root, loadValidators } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { RETENTION_HASHES } from '../src/review/retentionEvidence.js';

const base = { providerVersion: '6.66.0', versioningState: 'Enabled', requiredNoncurrentDays: 30, currentExpirationDays: 30, noncurrentExpirationState: 'present', noncurrentDays: 30, newerNoncurrentVersions: 'not_configured', inputLocation: 'synthetic/retention.tf' };
const cases = [
  ['R4_current_only', { noncurrentExpirationState: 'absent', noncurrentDays: null }, 'requirement_gap'],
  ['matching_threshold', {}, 'threshold_matches'],
  ['earlier_threshold', { noncurrentDays: 15 }, 'requirement_conflict'],
  ['later_threshold', { noncurrentDays: 60 }, 'requirement_conflict'],
  ['retained_count', { newerNoncurrentVersions: 3 }, 'requirement_conflict'],
  ['unknown_state', { versioningState: 'Unknown' }, 'needs_information'],
  ['unknown_block', { noncurrentExpirationState: 'unknown', noncurrentDays: null, newerNoncurrentVersions: null }, 'needs_information'],
  ['unknown_days', { noncurrentDays: null }, 'needs_information'],
  ['unknown_count', { newerNoncurrentVersions: null }, 'needs_information'],
  ['unknown_requirement', { requiredNoncurrentDays: null }, 'needs_information'],
  ['unsupported_provider', { providerVersion: '5.86.0' }, 'unsupported_version'],
  ['suspended_context', { versioningState: 'Suspended' }, 'unsupported_context'],
  ['disabled_context', { versioningState: 'Disabled' }, 'unsupported_context'],
  ['partial_conflict', { noncurrentDays: 60, newerNoncurrentVersions: null }, 'requirement_conflict'],
];

try {
  const validators = await loadValidators(); const results = [];
  const endpoint = 'http://127.0.0.1:3001/api/reviews/retention';
  const post = (input) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(10000) });
  for (let round = 0; round < 3; round++) for (const [caseId, overrides, expected] of cases) {
    const input = { ...base, ...overrides }; const started = performance.now();
    const response = await post(input); const report = await response.json(); const responseMs = performance.now() - started;
    if (!response.ok || !validators.RetentionReviewReport(report) || report.status !== expected || JSON.stringify(report.input) !== JSON.stringify(input)) throw new Error(`Unexpected live retention report for ${caseId}`);
    for (const source of report.sources) if (source.documentContentHash !== RETENTION_HASHES[source.documentId] || !source.content.includes(source.quote)) throw new Error('Live source identity mismatch');
    for (const issue of report.issues) if (issue.sourceIds.some((id) => !report.sources.find((source) => source.sourceId === id))) throw new Error('Issue citation has no verified source');
    if (caseId === 'partial_conflict' && !report.missingInformation.length) throw new Error('Known conflict hid unknown count');
    results.push({ round, caseId, input, expected, status: report.status, responseMs, serverMs: report.elapsedMs, issues: report.issues, missingInformation: report.missingInformation, sourceHashes: report.sources.map((source) => ({ sourceId: source.sourceId, documentContentHash: source.documentContentHash })) });
  }
  const invalid = await post({ ...base, noncurrentDays: '30' }); if (invalid.status !== 400) throw new Error('String days were accepted');
  const sorted = results.map((result) => result.responseMs).sort((a, b) => a - b); const mid = sorted.length / 2;
  const report = { verifiedAt: new Date().toISOString(), kind: 'synthetic-development-check', realParticipantCount: 0, method: 'documented_rule', ruleVersion: '1.0.0', providerVersion: '6.66.0', count: results.length, distinctCases: cases.length, firstResponseMs: results[0].responseMs, medianResponseMs: (sorted[mid - 1] + sorted[mid]) / 2, minResponseMs: sorted[0], maxResponseMs: sorted.at(-1), invalidInputRejected: true, results };
  await saveJson(resolve(root, 'docs/retention-review-results.json'), report);
  console.log(`${report.count} synthetic checks passed. First: ${report.firstResponseMs.toFixed(1)}ms; median: ${report.medianResponseMs.toFixed(1)}ms; max: ${report.maxResponseMs.toFixed(1)}ms. No model generation or answer cache.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
