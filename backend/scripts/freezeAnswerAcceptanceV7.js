import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceQuestionHistory, validateAcceptanceSpec, acceptanceProtocolIdentity,
  verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';
import { V7_BASE_COMMIT, V7_PREPARED_ON, V7_PREPARATION_PATHS, V7_PREFLIGHT_PATH,
  v7Git, verifyV7CandidateFiles, validateV7Preflight, verifyV7AgentAPreparation } from '../src/evaluation/acceptanceV7.js';

// Only after Agent A integration, independent source preflight and all offline
// checks. No readiness, request gate, embedding, retrieval or generation here.
if (process.argv.length !== 2) throw new Error('The fixed V7 freeze takes no arguments.');
const setId = 'answer-acceptance-v7', lockPath = resolve(root, 'evaluation/answer-acceptance-v7.lock.json');
try { await access(lockPath); throw new Error('The V7 freeze exists. Preserve it; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(v7Git(['branch', '--show-current']).toString().trim(), 'feature/acceptance-workflow');
const candidateCommit = v7Git(['rev-parse', 'HEAD']).toString().trim();
const candidate = await verifyV7CandidateFiles(candidateCommit, { requireClean: true });
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await json(V7_PREPARATION_PATHS[0]);
const history = await acceptanceQuestionHistory(setId, baseline);
const summary = validateAcceptanceSpec(spec, { setId, ...history,
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.ok(isDeepStrictEqual(await json(V7_PREPARATION_PATHS[2]), createReviewTemplate(spec)), 'Ledger must remain blank.');
const preparationFiles = await Promise.all(V7_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
const preflight = await json(V7_PREFLIGHT_PATH);
validateV7Preflight(preflight, spec, preparationFiles);
verifyV7AgentAPreparation(preflight.agentAPreparationCommit, candidateCommit);
const protocols = acceptanceProtocolIdentity(setId);
const lock = { setId, frozenOn: V7_PREPARED_ON, algorithm: 'sha256', appCheckpoint: V7_BASE_COMMIT,
  purpose: 'Separate pre-inference V7 evaluation of the published corrected candidate, source-authored tasks and fixed semantic rubric. All original histories/failed attempts remain immutable; routing, timing and mechanical checks are separate from source quality and human acceptance.',
  ...candidate, agentAPreparationCommit: preflight.agentAPreparationCommit,
  sourcePreflightSha256: hash(await readFile(resolve(root, V7_PREFLIGHT_PATH))), protocols };
await verifyFrozenFiles(lock, { setId, requiredPaths: candidate.files.map(entry => entry.path) });
const freezeSha256 = await writeNewJson(lockPath, lock);
const verified = await verifyAcceptance(setId);
console.log(JSON.stringify({ setId, summary, frozenFiles: lock.files.length, freezeSha256,
  identity: verified.identity, humanReviewerCount: 0, realParticipantCount: 0 }));
