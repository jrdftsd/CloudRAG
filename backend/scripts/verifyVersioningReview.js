import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';

try {
  const endpoint = 'http://127.0.0.1:3001/api/reviews/versioning';
  const results = [];
  for (let round = 0; round < 3; round++) for (const currentState of ['Enabled', 'Suspended', 'Disabled', 'Unknown']) for (const proposedState of ['Disabled', 'Enabled', 'Suspended']) {
    const input = { providerVersion: '6.66.0', currentState, proposedState, inputLocation: `synthetic/review-${round}.tf` };
    const started = performance.now();
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(10000) });
    const report = await response.json(); const responseMs = performance.now() - started;
    const expected = currentState === 'Unknown' ? 'needs_information' : proposedState === 'Disabled' && currentState !== 'Disabled' ? 'restriction_detected' : 'no_restriction_detected';
    if (!response.ok || report.status !== expected || report.method !== 'documented_rule') throw new Error('Unexpected live versioning review');
    const source = report.sources[0];
    if (!source || !source.content.includes(source.quote) || !report.limitations.length) throw new Error('Live review omitted verified evidence or limitations');
    results.push({ round, input, expected, status: report.status, responseMs, serverMs: report.elapsedMs, documentContentHash: source.documentContentHash });
  }
  const unsupported = await (await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ providerVersion: '5.86.0', currentState: 'Enabled', proposedState: 'Disabled' }) })).json();
  if (unsupported.status !== 'unsupported_version' || unsupported.sources.length) throw new Error('Unsupported version produced a version-matched finding');
  const invalid = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ providerVersion: '6.66.0', currentState: 'Enabled', proposedState: 'Unknown' }) });
  if (invalid.status !== 400) throw new Error('Invalid input was accepted');
  const sorted = results.map((r) => r.responseMs).sort((a, b) => a - b);
  const report = { verifiedAt: new Date().toISOString(), kind: 'synthetic-development-check', method: 'documented_rule', ruleVersion: '1.0.0', providerVersion: '6.66.0', count: results.length, firstResponseMs: results[0].responseMs, medianResponseMs: (sorted[17] + sorted[18]) / 2, minResponseMs: sorted[0], maxResponseMs: sorted.at(-1), unsupportedVersionWithheld: true, invalidInputRejected: true, results };
  await saveJson(resolve(root, 'docs/versioning-review-results.json'), report);
  console.log(`36 state-pair requests passed. First: ${report.firstResponseMs.toFixed(1)}ms; median: ${report.medianResponseMs.toFixed(1)}ms; max: ${report.maxResponseMs.toFixed(1)}ms. No model generation or answer-cache use.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
