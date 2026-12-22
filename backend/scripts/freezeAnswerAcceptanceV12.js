import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { root, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, createReviewTemplate, validateAcceptanceSpec,
  verifyAcceptance, verifyFrozenFiles, writeNewJson } from '../src/evaluation/acceptance.js';
import { v7Git as git } from '../src/evaluation/acceptanceV7.js';
import { V12_SET_ID, V12_SET_PATH, V12_LEDGER_PATH, V12_LOCK_PATH, V12_PREPARED_ON, v12Candidate, reserveV12Freeze } from '../src/evaluation/acceptanceV12.js';

// Locks the committed candidate once. Offline: no question, service or model is used.
// --check runs every check and stops before the one-time lock.
const checkOnly = process.argv[2] === '--check';
if (process.argv.length > (checkOnly ? 3 : 2)) throw new Error('Use no argument to lock v12, or --check to test without locking.');
const lockPath = resolve(root, V12_LOCK_PATH);
try { await access(lockPath); throw new Error('V12 is already locked. Keep that lock; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(git(['branch', '--show-current']).toString().trim(), 'chore/acceptance-v12');
// The owner's local preview settings may stay untracked; nothing else may differ.
const changes = git(['status', '--porcelain=v1', '--untracked-files=all']).toString().split('\n').filter(Boolean);
assert.deepEqual(changes.filter(line => line !== '?? .claude/launch.json'), [], 'Commit everything before locking v12.');

const readJson = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await readJson(V12_SET_PATH);
const summary = validateAcceptanceSpec(spec, { setId: V12_SET_ID, ...await acceptanceQuestionHistory(V12_SET_ID, baseline),
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.deepEqual(await readJson(V12_LEDGER_PATH), createReviewTemplate(spec), 'The grading sheet must be blank.');
const candidate = await v12Candidate(git(['rev-parse', 'HEAD']).toString().trim(), spec);
const lock = { setId: V12_SET_ID, frozenOn: V12_PREPARED_ON, algorithm: 'sha256',
  purpose: 'One lock of the unchanged app, its settings and sources, all earlier evaluations and the v12 questions, made before any v12 question is sent.',
  ...candidate, protocols: acceptanceProtocolIdentity(V12_SET_ID) };
await verifyFrozenFiles(lock, { setId: V12_SET_ID, requiredPaths: candidate.files.map(entry => entry.path) });
if (checkOnly) console.log(JSON.stringify({ readyToLock: true, summary, files: candidate.files.length, candidateCommit: candidate.candidateCommit }));
else {
  await reserveV12Freeze({ setId: V12_SET_ID, candidateCommit: candidate.candidateCommit });
  const freezeSha256 = await writeNewJson(lockPath, lock);
  await verifyAcceptance(V12_SET_ID);
  console.log(JSON.stringify({ locked: true, summary, files: lock.files.length, candidateCommit: candidate.candidateCommit, freezeSha256 }));
}
