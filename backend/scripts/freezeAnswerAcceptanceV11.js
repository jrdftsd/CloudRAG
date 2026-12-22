import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { root, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, createReviewTemplate, validateAcceptanceSpec,
  verifyAcceptance, verifyFrozenFiles, writeNewJson } from '../src/evaluation/acceptance.js';
import { v7Git as git } from '../src/evaluation/acceptanceV7.js';
import { V11_SET_ID, V11_SET_PATH, V11_LEDGER_PATH, V11_LOCK_PATH, V11_PREPARED_ON, v11Candidate, reserveV11Freeze } from '../src/evaluation/acceptanceV11.js';

// Locks the committed candidate once. Offline: no question, service or model is used.
// --check runs every check and stops before the one-time lock.
const checkOnly = process.argv[2] === '--check';
if (process.argv.length > (checkOnly ? 3 : 2)) throw new Error('Use no argument to lock v11, or --check to test without locking.');
const lockPath = resolve(root, V11_LOCK_PATH);
try { await access(lockPath); throw new Error('V11 is already locked. Keep that lock; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(git(['branch', '--show-current']).toString().trim(), 'chore/acceptance-v11');
// The owner's local preview settings may stay untracked; nothing else may differ.
const changes = git(['status', '--porcelain=v1', '--untracked-files=all']).toString().split('\n').filter(Boolean);
assert.deepEqual(changes.filter(line => line !== '?? .claude/launch.json'), [], 'Commit everything before locking v11.');

const readJson = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await readJson(V11_SET_PATH);
const summary = validateAcceptanceSpec(spec, { setId: V11_SET_ID, ...await acceptanceQuestionHistory(V11_SET_ID, baseline),
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.deepEqual(await readJson(V11_LEDGER_PATH), createReviewTemplate(spec), 'The grading sheet must be blank.');
const candidate = await v11Candidate(git(['rev-parse', 'HEAD']).toString().trim(), spec);
const lock = { setId: V11_SET_ID, frozenOn: V11_PREPARED_ON, algorithm: 'sha256',
  purpose: 'One lock of the unchanged app, its settings and sources, all earlier evaluations and the v11 questions, made before any v11 question is sent.',
  ...candidate, protocols: acceptanceProtocolIdentity(V11_SET_ID) };
await verifyFrozenFiles(lock, { setId: V11_SET_ID, requiredPaths: candidate.files.map(entry => entry.path) });
if (checkOnly) console.log(JSON.stringify({ readyToLock: true, summary, files: candidate.files.length, candidateCommit: candidate.candidateCommit }));
else {
  await reserveV11Freeze({ setId: V11_SET_ID, candidateCommit: candidate.candidateCommit });
  const freezeSha256 = await writeNewJson(lockPath, lock);
  await verifyAcceptance(V11_SET_ID);
  console.log(JSON.stringify({ locked: true, summary, files: lock.files.length, candidateCommit: candidate.candidateCommit, freezeSha256 }));
}
