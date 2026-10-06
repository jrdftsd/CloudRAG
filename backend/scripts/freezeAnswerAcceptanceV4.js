import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceRequiredPaths, acceptanceQuestionHistory, validateAcceptanceSpec,
  acceptanceProtocolIdentity, verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';

// A fixed, offline, create-only commitment. No inference, credentials, arbitrary
// provider/path selection or overwrite of historical sets is supported.
if (process.argv.length !== 2) throw new Error('This fixed v4 freeze command takes no arguments.');
const setId = 'answer-acceptance-v4';
const lockPath = resolve(root, 'evaluation/answer-acceptance-v4.lock.json');
try { await access(lockPath); throw new Error('The v4 freeze already exists. Preserve it; never refresh a frozen candidate.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const json = async path => JSON.parse(await readFile(resolve(root, path)));
const baseline = await loadBaseline(); await validateBaseline(baseline);
const spec = await json('evaluation/answer-acceptance-v4.json');
const history = await acceptanceQuestionHistory(setId, baseline);
const summary = validateAcceptanceSpec(spec, { setId, evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId), ...history });
assert.equal(spec.cases.length, 18); assert.equal(spec.cases.filter(entry => entry.expected === 'answered').length, 12);
assert.ok(isDeepStrictEqual(await json('evaluation/answer-acceptance-v4-review-template.json'), createReviewTemplate(spec)), 'The frozen ledger must remain blank.');

const parent = '22a05863dacdabf75e497550fd2980f01888076e';
const git = args => execFileSync('git', args, { cwd: root, windowsHide: true, maxBuffer: 96 * 1024 * 1024 });
const parentPaths = git(['ls-tree', '-r', '--name-only', '-z', parent]).toString().split('\0').filter(Boolean);
const runtimePaths = parentPaths.filter(path => /^(?:backend\/src\/(?:generation|retrieval|chunking|embeddings|reviews?|server)\/|frontend\/|data\/|config\/)/.test(path));
const batch = execFileSync('git', ['cat-file', '--batch'], { cwd: root, windowsHide: true,
  input: runtimePaths.map(path => `${parent}:${path}\n`).join(''), maxBuffer: 96 * 1024 * 1024 });
let offset = 0;
for (const path of runtimePaths) {
  const end = batch.indexOf(10, offset), match = batch.subarray(offset, end).toString().match(/^[a-f0-9]+ blob (\d+)$/);
  assert.ok(match, path); const size = Number(match[1]);
  assert.equal(hash(await readFile(resolve(root, path))), hash(batch.subarray(end + 1, end + 1 + size)), `Published app candidate changed: ${path}`);
  assert.equal(batch[end + 1 + size], 10); offset = end + 2 + size;
}
assert.equal(offset, batch.length);
const paths = [...new Set([...await acceptanceRequiredPaths(setId, { baseline }),
  ...baseline.manifest.documents.map(document => document.localPath)])].sort();
const files = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
const lock = { setId, frozenOn: '2026-10-05', algorithm: 'sha256', appCheckpoint: parent,
  purpose: 'Pre-evaluation v4 questions, criteria, blank ledger, workflow, published unchanged app and source history. Command1.1.0/observation1.0.0 are explicit; all prior failures remain development history. No inference or human acceptance is implied.', files };
acceptanceProtocolIdentity(setId);
await verifyFrozenFiles(lock, { setId, requiredPaths: paths });
const freezeSha256 = await writeNewJson(lockPath, lock);
const verified = await verifyAcceptance(setId);
console.log(JSON.stringify({ setId, summary, frozenFiles: files.length, freezeSha256,
  appCheckpoint: parent, unchangedPublishedRuntimeFiles: runtimePaths.length, identity: verified.identity,
  goldSections: verified.goldEvidence.length, humanReviewerCount: 0, realParticipantCount: 0 }));
