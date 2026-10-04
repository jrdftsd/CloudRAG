import { resolve } from 'node:path';
import { root, loadValidators } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { FLAGS, PUBLIC_ACCESS_HASH } from '../src/review/publicAccessEvidence.js';

try {
  const validators = await loadValidators(); const results = [];
  const endpoint = 'http://127.0.0.1:3001/api/reviews/public-access';
  const post = (input) => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(10000) });
  for (const projectRequirement of ['all_four_enabled', 'not_specified']) for (const a of [true, false, null]) for (const b of [true, false, null]) for (const c of [true, false, null]) for (const d of [true, false, null]) {
    const values = [a, b, c, d];
    const input = { providerVersion: '6.66.0', projectRequirement, proposedFlags: Object.fromEntries(FLAGS.map((flag, index) => [flag, values[index]])), inputLocation: 'synthetic/storage.tf' };
    const started = performance.now(); const response = await post(input); const report = await response.json(); const responseMs = performance.now() - started;
    const expected = projectRequirement === 'not_specified' ? 'needs_information' : values.includes(false) ? 'requirement_conflict' : values.includes(null) ? 'needs_information' : 'requirement_met';
    if (!response.ok || !validators.PublicAccessReviewReport(report) || report.status !== expected || report.requirementOrigin !== 'user_supplied') throw new Error('Live public-access report differed from expected behavior');
    for (const finding of report.findings) if (!report.sources.find((source) => source.sourceId === finding.sourceId)?.content.includes(finding.quote)) throw new Error('Finding quote is not in its source');
    if (report.sources.some((source) => source.documentContentHash !== PUBLIC_ACCESS_HASH || !source.content.includes(source.quote))) throw new Error('Live source provenance mismatch');
    if (projectRequirement === 'not_specified' && report.findings.some((finding) => finding.comparison !== 'not_evaluated')) throw new Error('Unsupplied requirement was evaluated');
    results.push({ input, expected, status: report.status, responseMs, serverMs: report.elapsedMs, conflicts: report.findings.filter((finding) => finding.comparison === 'conflict').map((finding) => finding.flag), missingInformation: report.missingInformation });
  }
  const unsupported = await (await post({ providerVersion: '5.86.0', projectRequirement: 'all_four_enabled', proposedFlags: Object.fromEntries(FLAGS.map((flag) => [flag, false])) })).json();
  if (unsupported.status !== 'unsupported_version' || unsupported.sources.length || unsupported.findings.length) throw new Error('Unsupported version was not withheld');
  const invalid = await post({ providerVersion: '6.66.0', projectRequirement: 'all_four_enabled', proposedFlags: Object.fromEntries(FLAGS.map((flag) => [flag, 'false'])) });
  if (invalid.status !== 400) throw new Error('String flags were accepted');
  const sorted = results.map((result) => result.responseMs).sort((a, b) => a - b); const mid = sorted.length / 2;
  const report = { verifiedAt: new Date().toISOString(), kind: 'synthetic-development-check', realParticipantCount: 0, method: 'documented_rule', ruleVersion: '1.0.0', providerVersion: '6.66.0', documentContentHash: PUBLIC_ACCESS_HASH, count: results.length, firstResponseMs: results[0].responseMs, medianResponseMs: (sorted[mid - 1] + sorted[mid]) / 2, minResponseMs: sorted[0], maxResponseMs: sorted.at(-1), unsupportedVersionWithheld: true, invalidInputRejected: true, results };
  await saveJson(resolve(root, 'docs/public-access-review-results.json'), report);
  console.log(`${report.count} synthetic checks passed. First: ${report.firstResponseMs.toFixed(1)}ms; median: ${report.medianResponseMs.toFixed(1)}ms; max: ${report.maxResponseMs.toFixed(1)}ms. No model generation or answer cache.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
