import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { root, hash } from '../../scripts/validateBaseline.js';
import { v7Git as git, v7CommittedPaths, v7CommittedFiles, collectQuestionStrings } from './acceptanceV7.js';

export const V12_SET_ID = 'answer-acceptance-v12';
export const V12_BASE_COMMIT = '4c0f930c1fbe76aa00fecfdfa2b8a35084c6f8c3';
export const V12_PREPARED_ON = '2026-12-23';
export const V12_PROTOCOLS = Object.freeze({ answerProtocol: 'source-selections-1.7.0',
  answerContextProtocol: 'document-scoped-context-1.4.0', commandRequestProtocol: 'command-request-1.4.0',
  observationRequestProtocol: 'observation-request-1.4.0', scopeRequestProtocol: 'scope-request-1.3.0',
  subjectRequestProtocol: 'subject-request-1.0.0' });
export const V12_SET_PATH = 'evaluation/answer-acceptance-v12.json';
export const V12_RUBRIC_PATH = 'docs/answer-quality-acceptance-v12.md';
export const V12_LEDGER_PATH = 'evaluation/answer-acceptance-v12-review-template.json';
export const V12_LOCK_PATH = 'evaluation/answer-acceptance-v12.lock.json';
export const V12_PREPARATION_PATHS = Object.freeze([V12_SET_PATH, V12_RUBRIC_PATH, V12_LEDGER_PATH]);
export const V12_SOURCE_CHECK_PATH = 'docs/answer-quality-acceptance-v12-source-check-2026-12-23.json';
export const V12_RECEIPT_PATH = 'docs/answer-quality-acceptance-v12-offline-checks-2026-12-23.json';
export const V12_CAPTURE_RESERVATION = 'evaluation/results/acceptance-v12-capture-reservation.json';

const COMMIT = /^[a-f0-9]{40}$/;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const range = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`);
const readJson = async (path, directory) => JSON.parse(await readFile(resolve(directory, path), 'utf8'));

export function validateV12Composition(spec) {
  const count = (group, expected) => spec.cases.filter(entry => entry.group === group && entry.expected === expected).length;
  if (!same(spec.cases.map(entry => entry.id), [...range('P', 18), ...range('Q', 6)])
      || !spec.cases.every(entry => entry.group === (entry.id.startsWith('P') ? 'everyday' : 'hard') && entry.forbidden.length)
      || count('everyday', 'answered') !== 13 || count('everyday', 'abstained') !== 5
      || count('hard', 'answered') !== 4 || count('hard', 'abstained') !== 2) {
    throw new Error('V12 requires 18 everyday cases (13 answerable) then 6 hard cases (4 answerable), each with a forbidden criterion.');
  }
}

// Only evaluation files may differ from the app version being tested.
const WORKFLOW_ADDITION = /^backend\/(?:src\/evaluation\/acceptanceV12(?:Audit)?|scripts\/(?:freeze|audit|grade)AnswerAcceptanceV12|tests\/acceptanceV12\.test)\.js$/;
const WORKFLOW_EDITS = new Set(['backend/src/evaluation/acceptance.js', 'backend/tests/acceptance.test.js',
  ...[6, 7, 8, 9, 10, 11].map(version => `backend/tests/acceptanceV${version}.test.js`)]);
export function v12AppDrift(changes, before, after) {
  return changes.filter(([status, path]) => {
    if (status === 'A') return !/^(?:docs|evaluation)\//.test(path) && !WORKFLOW_ADDITION.test(path);
    if (status !== 'M') return true;
    if (WORKFLOW_EDITS.has(path)) return false;
    if (path === 'README.md' || path === 'AGENTS.md') return !after(path).subarray(0, before(path).length).equals(before(path));
    if (path === 'package.json') return after(path).toString() !== before(path).toString()
      .replace('answerAcceptance.js --v11 verify', 'answerAcceptance.js --v12 verify')
      .replace('answerAcceptance.js --v11 prepare', 'answerAcceptance.js --v12 prepare');
    return true;
  }).map(([, path]) => path);
}
const changedFiles = (from, to, directory) => {
  const parts = git(['diff', '--name-status', '--no-renames', '-z', from, to], directory).toString().split('\0').filter(Boolean);
  return Array.from({ length: parts.length / 2 }, (_, index) => [parts[index * 2], parts[index * 2 + 1]]);
};

function inventoryPath(path) {
  return path !== V12_LOCK_PATH && !path.endsWith('.gitkeep')
    && (['.gitattributes', 'package.json', 'package-lock.json', 'compose.db.yaml'].includes(path)
      || /^(?:backend|config|data|docs|evaluation|frontend)\//.test(path));
}
export function v12RequiredPaths({ candidateCommit = V12_BASE_COMMIT, rootDirectory = root } = {}) {
  return [...new Set([...v7CommittedPaths(V12_BASE_COMMIT, rootDirectory), ...v7CommittedPaths(candidateCommit, rootDirectory)]
    .filter(inventoryPath).concat(V12_PREPARATION_PATHS, V12_SOURCE_CHECK_PATH, V12_RECEIPT_PATH))].sort();
}
export async function v12DevelopmentQuestionHistory() {
  const questions = new Set();
  const paths = v7CommittedPaths(V12_BASE_COMMIT).filter(path => /^(?:docs|evaluation)\/.*\.json$/.test(path));
  for (const bytes of v7CommittedFiles(V12_BASE_COMMIT, paths).values()) collectQuestionStrings(JSON.parse(bytes), questions);
  return [...questions];
}

export function validateV12SourceCheck(record, spec) {
  if (record?.kind !== 'v12-source-check' || record.preparedOn !== V12_PREPARED_ON || !COMMIT.test(record.preparationCommit ?? '')
      || record.questionsSentToApp !== false || record.humanReviewerCount !== 0 || !nonempty(record.reviewer?.id)
      || record.reviewer.separateFromAuthor !== true || record.reviewer.authoredQuestions !== false
      || !same(record.cases?.map(entry => entry.id), spec.cases.map(entry => entry.id))
      || !record.cases.every((entry, index) => entry.verdict === 'confirmed'
        && same(entry.criteria?.map(item => item.id), [...spec.cases[index].required, ...spec.cases[index].forbidden].map(item => item.id))
        && entry.criteria.every(item => item.verified === true && nonempty(item.basis)))) {
    throw new Error('V12 needs a complete source check from a separate session that confirms every criterion.');
  }
}
export function validateV12Receipt(receipt) {
  const passed = (command, where) => receipt.checks?.some(check => check.command === command && check.where === where && check.passed === true);
  if (receipt?.kind !== 'v12-offline-checks' || !COMMIT.test(receipt.checkedCommit ?? '') || receipt.freshCloneBytesMatch !== true
      || !['npm run validate', 'npm test', 'npm run build'].every(command =>
        ['project folder', 'fresh clone'].every(where => passed(command, where)))) {
    throw new Error('V12 needs all offline checks to pass in the project folder and in a fresh clone.');
  }
}

// Everything the lock claims, recomputed from Git and the working files.
export async function v12Candidate(candidateCommit, spec, rootDirectory = root) {
  if (!COMMIT.test(candidateCommit ?? '')) throw new Error('V12 requires an exact candidate commit.');
  const ancestor = (older, newer) => git(['merge-base', '--is-ancestor', older, newer], rootDirectory);
  for (const [key, value] of [['core.autocrlf', 'false'], ['core.eol', 'lf']]) {
    if (git(['config', '--local', '--get', key], rootDirectory).toString().trim() !== value) throw new Error(`V12 requires repository-local ${key}=${value}.`);
  }
  ancestor(V12_BASE_COMMIT, candidateCommit);
  const blob = commit => path => v7CommittedFiles(commit, [path], rootDirectory).get(path);
  const drift = v12AppDrift(changedFiles(V12_BASE_COMMIT, candidateCommit, rootDirectory), blob(V12_BASE_COMMIT), blob(candidateCommit));
  if (drift.length) throw new Error(`V12 must not change the app or earlier records: ${drift.join(', ')}`);

  const sourceCheck = await readJson(V12_SOURCE_CHECK_PATH, rootDirectory);
  validateV12SourceCheck(sourceCheck, spec);
  ancestor(V12_BASE_COMMIT, sourceCheck.preparationCommit); ancestor(sourceCheck.preparationCommit, candidateCommit);
  if (!same(changedFiles(V12_BASE_COMMIT, sourceCheck.preparationCommit, rootDirectory).map(([, path]) => path).sort(), [...V12_PREPARATION_PATHS].sort())
      || changedFiles(sourceCheck.preparationCommit, candidateCommit, rootDirectory).some(([, path]) => V12_PREPARATION_PATHS.includes(path))) {
    throw new Error('V12 questions must be committed alone and stay unchanged after the source check.');
  }
  const receipt = await readJson(V12_RECEIPT_PATH, rootDirectory);
  validateV12Receipt(receipt);
  ancestor(receipt.checkedCommit, candidateCommit);
  if (!same(changedFiles(receipt.checkedCommit, candidateCommit, rootDirectory).map(([, path]) => path), [V12_RECEIPT_PATH])) {
    throw new Error('V12 files changed after the offline checks.');
  }
  const paths = v12RequiredPaths({ candidateCommit, rootDirectory });
  const committed = v7CommittedFiles(candidateCommit, paths, rootDirectory), files = [];
  for (const path of paths) {
    const bytes = await readFile(resolve(rootDirectory, path));
    if (!bytes.equals(committed.get(path))) throw new Error(`Uncommitted candidate bytes: ${path}`);
    files.push({ path, sha256: hash(bytes) });
  }
  return { candidateBaseCommit: V12_BASE_COMMIT, candidateCommit, preparationCommit: sourceCheck.preparationCommit,
    candidateTree: git(['rev-parse', `${candidateCommit}^{tree}`], rootDirectory).toString().trim(), files };
}
export async function verifyV12Binding(lock, spec, protocols, rootDirectory = root) {
  const candidate = await v12Candidate(lock.candidateCommit, spec, rootDirectory);
  if (!Object.entries(candidate).every(([key, value]) => same(lock[key], value)) || !same(lock.protocols, protocols)) {
    throw new Error('V12 lock no longer matches its candidate.');
  }
  const { files, ...identity } = candidate;
  return identity;
}

// Create-only records in shared Git metadata, so another checkout can't lock or run v12 again.
export function v12ReservationPath(kind, rootDirectory = root) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], rootDirectory).toString().trim();
  return resolve(common, 'cloudrag-acceptance', `${V12_SET_ID}-${kind}-reservation.json`);
}
async function reserve(kind, details, rootDirectory) {
  const path = v12ReservationPath(kind, rootDirectory);
  const record = { kind: `one-v12-${kind}`, ...details, reservedAt: new Date().toISOString(), retryPermitted: false };
  await mkdir(resolve(path, '..'), { recursive: true });
  try { await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' }); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`V12 ${kind} was already reserved. Keep the original attempt; there is no retry.`);
    throw error;
  }
  return record;
}
export async function reserveV12Freeze(identity, rootDirectory = root) {
  if (identity.setId !== V12_SET_ID || !COMMIT.test(identity.candidateCommit ?? '')) throw new Error('Invalid V12 freeze reservation.');
  await reserve('freeze', { identity }, rootDirectory);
}
export async function reserveV12Capture(identity, runLabel, rootDirectory = root) {
  if (identity.setId !== V12_SET_ID || !/^[a-f0-9]{64}$/.test(identity.freezeSha256 ?? '')
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(runLabel ?? '')) throw new Error('Invalid V12 capture reservation.');
  // A used label must fail before the only attempt is spent.
  try { await access(resolve(rootDirectory, 'evaluation/results', `acceptance-${runLabel}`)); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const record = await reserve('capture', { runLabel, identity }, rootDirectory);
    const path = resolve(rootDirectory, V12_CAPTURE_RESERVATION);
    await mkdir(resolve(path, '..'), { recursive: true });
    await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
    return;
  }
  throw new Error('That V12 run label already exists.');
}
export async function verifyV12CaptureReservation(localRecord, rootDirectory = root) {
  if (!same(JSON.parse(await readFile(v12ReservationPath('capture', rootDirectory), 'utf8')), localRecord)) throw new Error('V12 capture reservation changed.');
}
