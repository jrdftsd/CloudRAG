import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceQuestionHistory, validateAcceptanceSpec, acceptanceProtocolIdentity,
  verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';
import { V8_BASE_COMMIT, V8_PREPARED_ON, V8_PREPARATION_PATHS, V8_PREFLIGHT_PATH, V8_OFFLINE_VERIFICATION_PATH,
  v8Git, verifyV8CandidateFiles, validateV8Preflight, verifyV8Preparation, v8SourceEvidence,
  reserveV8Freeze, verifyV8OfflineVerification } from '../src/evaluation/acceptanceV8.js';

// Only committed preparation, fresh separate full-source preflight and completed
// offline verification. No candidate request gates, readiness, services or probes.
if (process.argv.length !== 2) throw new Error('The fixed V8 freeze takes no arguments.');
const setId = 'answer-acceptance-v8', lockPath = resolve(root, 'evaluation/answer-acceptance-v8.lock.json');
try { await access(lockPath); throw new Error('The V8 freeze exists. Preserve it; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(v8Git(['branch', '--show-current']).toString().trim(), 'feature/acceptance-v8');
const candidateCommit = v8Git(['rev-parse', 'HEAD']).toString().trim();
const candidate = await verifyV8CandidateFiles(candidateCommit, { requireClean: true });
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await json(V8_PREPARATION_PATHS[0]);
const history = await acceptanceQuestionHistory(setId, baseline);
const summary = validateAcceptanceSpec(spec, { setId, ...history,
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.ok(same(await json(V8_PREPARATION_PATHS[2]), createReviewTemplate(spec)), 'Ledger must remain blank.');
const preparationFiles = await Promise.all(V8_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
const sourceEvidence = await v8SourceEvidence(spec, baseline);
const preflight = await json(V8_PREFLIGHT_PATH);
validateV8Preflight(preflight, spec, preparationFiles, sourceEvidence);
verifyV8Preparation(preflight.preparationCommit, candidateCommit);
const sourcePreflightSha256 = hash(await readFile(resolve(root, V8_PREFLIGHT_PATH)));
await verifyV8OfflineVerification(await json(V8_OFFLINE_VERIFICATION_PATH), candidateCommit,
  { preparationCommit: preflight.preparationCommit, sourcePreflightSha256, requiredPaths: candidate.files.map(entry => entry.path) });
const protocols = acceptanceProtocolIdentity(setId);
const lock = { setId, frozenOn: V8_PREPARED_ON, algorithm: 'sha256', appCheckpoint: V8_BASE_COMMIT,
  purpose: 'Separate pre-inference V8 evaluation of unchanged published corrected app; committed new tasks and semantic rubric, fresh implementing-team source preflight, one shared create-only freeze/capture. Historical failures remain literal; mechanics/routing/timing are separate from source quality and human acceptance.',
  ...candidate, preparationCommit: preflight.preparationCommit, preparationFiles, sourceEvidence,
  sourcePreflightSha256, offlineVerificationSha256: hash(await readFile(resolve(root, V8_OFFLINE_VERIFICATION_PATH))), protocols };
await verifyFrozenFiles(lock, { setId, requiredPaths: candidate.files.map(entry => entry.path) });
await reserveV8Freeze({ setId, candidateCommit, candidateTree: candidate.candidateTree,
  preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256 });
const freezeSha256 = await writeNewJson(lockPath, lock);
const verified = await verifyAcceptance(setId);
console.log(JSON.stringify({ setId, summary, frozenFiles: lock.files.length, freezeSha256,
  identity: verified.identity, humanReviewerCount: 0, realParticipantCount: 0 }));
