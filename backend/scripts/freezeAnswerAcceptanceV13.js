import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { root, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, createReviewTemplate, validateAcceptanceSpec,
  verifyAcceptance, verifyFrozenFiles, writeNewJson } from '../src/evaluation/acceptance.js';
import { v7Git as git } from '../src/evaluation/acceptanceV7.js';
import { V13_SET_ID, V13_SET_PATH, V13_LEDGER_PATH, V13_LOCK_PATH, V13_PREPARED_ON, v13Candidate, reserveV13Freeze } from '../src/evaluation/acceptanceV13.js';

// Locks the committed candidate once. Offline: no question, service or model is used.
// --check runs every check and stops before the one-time lock.
const checkOnly = process.argv[2] === '--check';
if (process.argv.length > (checkOnly ? 3 : 2)) throw new Error('Use no argument to lock v13, or --check to test without locking.');
const lockPath = resolve(root, V13_LOCK_PATH);
try { await access(lockPath); throw new Error('V13 is already locked. Keep that lock; never refresh it.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
assert.equal(git(['branch', '--show-current']).toString().trim(), 'chore/acceptance-v13');
// The owner's local preview settings may stay untracked; nothing else may differ.
const changes = git(['status', '--porcelain=v1', '--untracked-files=all']).toString().split('\n').filter(Boolean);
assert.deepEqual(changes.filter(line => line !== '?? .claude/launch.json'), [], 'Commit everything before locking v13.');

const readJson = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await readJson(V13_SET_PATH);
const summary = validateAcceptanceSpec(spec, { setId: V13_SET_ID, ...await acceptanceQuestionHistory(V13_SET_ID, baseline),
  evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) });
assert.deepEqual(await readJson(V13_LEDGER_PATH), createReviewTemplate(spec), 'The grading sheet must be blank.');
const candidate = await v13Candidate(git(['rev-parse', 'HEAD']).toString().trim(), spec);
const lock = { setId: V13_SET_ID, frozenOn: V13_PREPARED_ON, algorithm: 'sha256',
  purpose: 'One lock of the unchanged app, its settings and sources, all earlier evaluations and the v13 questions, made before any v13 question is sent.',
  ...candidate, protocols: acceptanceProtocolIdentity(V13_SET_ID) };
await verifyFrozenFiles(lock, { setId: V13_SET_ID, requiredPaths: candidate.files.map(entry => entry.path) });
if (checkOnly) console.log(JSON.stringify({ readyToLock: true, summary, files: candidate.files.length, candidateCommit: candidate.candidateCommit }));
else {
  await reserveV13Freeze({ setId: V13_SET_ID, candidateCommit: candidate.candidateCommit });
  const freezeSha256 = await writeNewJson(lockPath, lock);
  await verifyAcceptance(V13_SET_ID);
  console.log(JSON.stringify({ locked: true, summary, files: lock.files.length, candidateCommit: candidate.candidateCommit, freezeSha256 }));
}
