import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceQuestionHistory, validateAcceptanceSpec, acceptanceProtocolIdentity,
  verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';
import { V9_BASE_COMMIT, V9_PREPARED_ON, V9_PREPARATION_PATHS, V9_PREFLIGHT_PATH, V9_OFFLINE_VERIFICATION_PATH,
  v9Git, verifyV9CandidateFiles, validateV9Preflight, verifyV9Preparation, v9SourceEvidence,
  reserveV9Freeze, verifyV9OfflineVerification } from '../src/evaluation/acceptanceV9.js';

// Only committed preparation, fresh separate full-source preflight and completed
// offline verification. No candidate request gates, readiness, services or probes.
if (process.argv.length !== 2) throw new Error('The fixed V9 freeze takes no arguments.');
const setId = 'answer-acceptance-v9', lockPath = resolve(root, 'evaluation/answer-acceptance-v9.lock.json');
try { await access(lockPath); throw new Error('The V9 freeze exists. Preserve it; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(v9Git(['branch', '--show-current']).toString().trim(), 'codex/acceptance-v9');
const candidateCommit = v9Git(['rev-parse', 'HEAD']).toString().trim();
const candidate = await verifyV9CandidateFiles(candidateCommit, { requireClean: true });
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await json(V9_PREPARATION_PATHS[0]);
const history = await acceptanceQuestionHistory(setId, baseline);
const summary = validateAcceptanceSpec(spec, { setId, ...history,
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.ok(same(await json(V9_PREPARATION_PATHS[2]), createReviewTemplate(spec)), 'Ledger must remain blank.');
const preparationFiles = await Promise.all(V9_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
const sourceEvidence = await v9SourceEvidence(spec, baseline);
const preflight = await json(V9_PREFLIGHT_PATH);
validateV9Preflight(preflight, spec, preparationFiles, sourceEvidence);
verifyV9Preparation(preflight.preparationCommit, candidateCommit);
const sourcePreflightSha256 = hash(await readFile(resolve(root, V9_PREFLIGHT_PATH)));
await verifyV9OfflineVerification(await json(V9_OFFLINE_VERIFICATION_PATH), candidateCommit,
  { preparationCommit: preflight.preparationCommit, sourcePreflightSha256, requiredPaths: candidate.files.map(entry => entry.path) });
const protocols = acceptanceProtocolIdentity(setId);
const lock = { setId, frozenOn: V9_PREPARED_ON, algorithm: 'sha256', appCheckpoint: V9_BASE_COMMIT,
  purpose: 'Separate pre-inference V9 evaluation of unchanged published corrected app; committed new tasks and semantic rubric, fresh implementing-team source preflight, one shared create-only freeze/capture. Historical failures remain literal; mechanics/routing/timing are separate from source quality and human acceptance.',
  ...candidate, preparationCommit: preflight.preparationCommit, preparationFiles, sourceEvidence,
  sourcePreflightSha256, offlineVerificationSha256: hash(await readFile(resolve(root, V9_OFFLINE_VERIFICATION_PATH))), protocols };
await verifyFrozenFiles(lock, { setId, requiredPaths: candidate.files.map(entry => entry.path) });
await reserveV9Freeze({ setId, candidateCommit, candidateTree: candidate.candidateTree,
  preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256 });
const freezeSha256 = await writeNewJson(lockPath, lock);
const verified = await verifyAcceptance(setId);
console.log(JSON.stringify({ setId, summary, frozenFiles: lock.files.length, freezeSha256,
  identity: verified.identity, humanReviewerCount: 0, realParticipantCount: 0 }));
