import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { createAnswerService } from '../src/generation/service.js';

// Capture observations only: semantic/completeness grades require separate review.
// Never treat keyword matching or matching response status as quality acceptance.
try {
  const args = process.argv.slice(2);
  const caseFiles = { '--followup': 'evaluation/answer-quality-followup-cases.json', '--final': 'evaluation/source-selection-final-cases.json' };
  const caseFile = caseFiles[args[0]];
  if (caseFile) args.shift();
  const caseBytes = await readFile(resolve(root, caseFile ?? 'evaluation/answer-quality-cases.json'));
  const spec = JSON.parse(caseBytes); const config = JSON.parse(await readFile(resolve(root, 'config/generation.local.json'), 'utf8'));
  const runLabel = args[0] ?? 'initial';
  if (!/^[a-z0-9-]+$/.test(runLabel)) throw new Error('Use a simple run label');
  const reportPath = resolve(root, `docs/answer-quality-results-${runLabel}.json`);
  const exists = await access(reportPath).then(() => true, (error) => { if (error.code === 'ENOENT') return false; throw error; });
  if (exists) throw new Error('That quality report already exists; choose a new run label to preserve observations');
  const selectedIds = args.slice(1);
  if (selectedIds.some((id) => !spec.cases.some((entry) => entry.id === id))) throw new Error('Unknown case ID');
  const cases = selectedIds.length ? spec.cases.filter((entry) => selectedIds.includes(entry.id)) : spec.cases;
  const service = await createAnswerService(); await service.ready();
  const report = { capturedAt: new Date().toISOString(), kind: spec.kind, setId: spec.setId, caseFileHash: hash(caseBytes), config, runLabel, realParticipantCount: 0, limitations: spec.limitations, cases: [] };
  const raw = { ...report, cases: [] };
  for (const entry of cases) {
    console.log(`Starting ${entry.id}`);
    try {
      const result = await service.answer(entry.question);
      raw.cases.push({ ...entry, result });
      const { status, reason, answer, blocks, elapsedMs, usage, cache, debug } = result;
      report.cases.push({ ...entry, status, reason, answer, blocks, elapsedMs, usage, cache, debug, matchesExpectedStatus: status === entry.expected, sources: result.sources.map(({sourceId,pointId,evidenceId,sourceType,canonicalUrl,sourceRevision,contentHash,headingPath}) => ({sourceId,pointId,evidenceId,sourceType,canonicalUrl,sourceRevision,contentHash,headingPath})) });
      console.log(`${entry.id}: ${status}; ${(elapsedMs / 1000).toFixed(2)}s; input eval ${((usage?.promptEvalMs ?? 0) / 1000).toFixed(2)}s`);
    } catch (error) {
      const failure = { ...entry, status: 'error', error: { code: error.code ?? 'ERROR', message: error.message }, matchesExpectedStatus: false };
      raw.cases.push(failure); report.cases.push(failure); console.log(`${entry.id}: ERROR ${failure.error.code}`);
    }
    await saveJson(resolve(root, `evaluation/results/answer-quality-${runLabel}.json`), raw);
    await saveJson(resolve(root, `docs/answer-quality-results-${runLabel}.json`), report);
  }
  report.finishedAt = new Date().toISOString();
  await saveJson(resolve(root, `docs/answer-quality-results-${runLabel}.json`), report);
  console.log(`Captured ${report.cases.length} cases. Status agreement ${report.cases.filter((c) => c.matchesExpectedStatus).length}/${report.cases.length}; semantic review still required.`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
