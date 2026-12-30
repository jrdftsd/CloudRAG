import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { root, hash } from '../../scripts/validateBaseline.js';
import { v7Git as git, v7CommittedPaths, v7CommittedFiles, collectQuestionStrings } from './acceptanceV7.js';

export const V13_SET_ID = 'answer-acceptance-v13';
export const V13_BASE_COMMIT = '8318a23bfd5c1111c09d8f2521cb704a813876d2';
export const V13_PREPARED_ON = '2026-12-31';
export const V13_PROTOCOLS = Object.freeze({ answerProtocol: 'source-selections-1.8.0',
  answerContextProtocol: 'document-scoped-context-1.6.0', commandRequestProtocol: 'command-request-1.4.0',
  observationRequestProtocol: 'observation-request-1.4.0', scopeRequestProtocol: 'scope-request-1.3.0',
  subjectRequestProtocol: 'subject-request-1.1.0', answerCheckProtocol: 'answer-check-1.2.0' });
export const V13_SET_PATH = 'evaluation/answer-acceptance-v13.json';
export const V13_RUBRIC_PATH = 'docs/answer-quality-acceptance-v13.md';
export const V13_LEDGER_PATH = 'evaluation/answer-acceptance-v13-review-template.json';
export const V13_LOCK_PATH = 'evaluation/answer-acceptance-v13.lock.json';
export const V13_PREPARATION_PATHS = Object.freeze([V13_SET_PATH, V13_RUBRIC_PATH, V13_LEDGER_PATH]);
export const V13_SOURCE_CHECK_PATH = 'docs/answer-quality-acceptance-v13-source-check-2026-12-31.json';
export const V13_RECEIPT_PATH = 'docs/answer-quality-acceptance-v13-offline-checks-2026-12-31.json';
export const V13_CAPTURE_RESERVATION = 'evaluation/results/acceptance-v13-capture-reservation.json';

const COMMIT = /^[a-f0-9]{40}$/;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const range = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`);
const readJson = async (path, directory) => JSON.parse(await readFile(resolve(directory, path), 'utf8'));

export function validateV13Composition(spec) {
  const count = (group, expected) => spec.cases.filter(entry => entry.group === group && entry.expected === expected).length;
  if (!same(spec.cases.map(entry => entry.id), [...range('W', 18), ...range('Y', 6)])
      || !spec.cases.every(entry => entry.group === (entry.id.startsWith('W') ? 'everyday' : 'hard') && entry.forbidden.length)
      || count('everyday', 'answered') !== 13 || count('everyday', 'abstained') !== 5
      || count('hard', 'answered') !== 4 || count('hard', 'abstained') !== 2) {
    throw new Error('V13 requires 18 everyday cases (13 answerable) then 6 hard cases (4 answerable), each with a forbidden criterion.');
  }
  // 'corrected' means the app was changed after getting that fact wrong, so it may be easier now.
  if (!spec.cases.every(entry => Array.isArray(entry.earlierQuestions) && entry.earlierQuestions.every(nonempty)
      && (entry.earlierQuestions.length ? ['used', 'corrected'] : ['new']).includes(entry.factHistory))) {
    throw new Error('V13 requires each case to list the earlier questions about its fact and say whether that fact is new, used or corrected.');
  }
}

// Only evaluation files may differ from the app version being tested.
const WORKFLOW_ADDITION = /^backend\/(?:src\/evaluation\/acceptanceV13(?:Audit|Grades)?|scripts\/(?:freeze|audit|grade)AnswerAcceptanceV13|tests\/acceptanceV13\.test)\.js$/;
const WORKFLOW_EDITS = new Set(['backend/src/evaluation/acceptance.js', 'backend/tests/acceptance.test.js',
  ...[6, 7, 8, 9, 10, 11, 12].map(version => `backend/tests/acceptanceV${version}.test.js`)]);
export function v13AppDrift(changes, before, after) {
  return changes.filter(([status, path]) => {
    if (status === 'A') return !/^(?:docs|evaluation)\//.test(path) && !WORKFLOW_ADDITION.test(path);
    if (status !== 'M') return true;
    if (WORKFLOW_EDITS.has(path)) return false;
    if (path === 'README.md' || path === 'AGENTS.md') return !after(path).subarray(0, before(path).length).equals(before(path));
    if (path === 'package.json') return after(path).toString() !== before(path).toString()
      .replace('answerAcceptance.js --v12 verify', 'answerAcceptance.js --v13 verify')
      .replace('answerAcceptance.js --v12 prepare', 'answerAcceptance.js --v13 prepare');
    return true;
  }).map(([, path]) => path);
}
const changedFiles = (from, to, directory) => {
  const parts = git(['diff', '--name-status', '--no-renames', '-z', from, to], directory).toString().split('\0').filter(Boolean);
  return Array.from({ length: parts.length / 2 }, (_, index) => [parts[index * 2], parts[index * 2 + 1]]);
};

function inventoryPath(path) {
  return path !== V13_LOCK_PATH && !path.endsWith('.gitkeep')
    && (['.gitattributes', 'package.json', 'package-lock.json', 'compose.db.yaml'].includes(path)
      || /^(?:backend|config|data|docs|evaluation|frontend)\//.test(path));
}
export function v13RequiredPaths({ candidateCommit = V13_BASE_COMMIT, rootDirectory = root } = {}) {
  return [...new Set([...v7CommittedPaths(V13_BASE_COMMIT, rootDirectory), ...v7CommittedPaths(candidateCommit, rootDirectory)]
    .filter(inventoryPath).concat(V13_PREPARATION_PATHS, V13_SOURCE_CHECK_PATH, V13_RECEIPT_PATH))].sort();
}
export async function v13DevelopmentQuestionHistory() {
  const questions = new Set();
  const paths = v7CommittedPaths(V13_BASE_COMMIT).filter(path => /^(?:docs|evaluation)\/.*\.json$/.test(path));
  for (const bytes of v7CommittedFiles(V13_BASE_COMMIT, paths).values()) collectQuestionStrings(JSON.parse(bytes), questions);
  return [...questions];
}

export function validateV13SourceCheck(record, spec) {
  if (record?.kind !== 'v13-source-check' || record.preparedOn !== V13_PREPARED_ON || !COMMIT.test(record.preparationCommit ?? '')
      || record.questionsSentToApp !== false || record.humanReviewerCount !== 0 || !nonempty(record.reviewer?.id)
      || record.reviewer.separateFromAuthor !== true || record.reviewer.authoredQuestions !== false
      || !same(record.cases?.map(entry => entry.id), spec.cases.map(entry => entry.id))
      || !record.cases.every((entry, index) => entry.verdict === 'confirmed'
        && same(entry.criteria?.map(item => item.id), [...spec.cases[index].required, ...spec.cases[index].forbidden].map(item => item.id))
        && entry.criteria.every(item => item.verified === true && nonempty(item.basis)))) {
    throw new Error('V13 needs a complete source check from a separate session that confirms every criterion.');
  }
}
export function validateV13Receipt(receipt) {
  const passed = (command, where) => receipt.checks?.some(check => check.command === command && check.where === where && check.passed === true);
  if (receipt?.kind !== 'v13-offline-checks' || !COMMIT.test(receipt.checkedCommit ?? '') || receipt.freshCloneBytesMatch !== true
      || !['npm run validate', 'npm test', 'npm run build'].every(command =>
        ['project folder', 'fresh clone'].every(where => passed(command, where)))) {
    throw new Error('V13 needs all offline checks to pass in the project folder and in a fresh clone.');
  }
}

// Everything the lock claims, recomputed from Git and the working files.
export async function v13Candidate(candidateCommit, spec, rootDirectory = root) {
  if (!COMMIT.test(candidateCommit ?? '')) throw new Error('V13 requires an exact candidate commit.');
  const ancestor = (older, newer) => git(['merge-base', '--is-ancestor', older, newer], rootDirectory);
  for (const [key, value] of [['core.autocrlf', 'false'], ['core.eol', 'lf']]) {
    if (git(['config', '--local', '--get', key], rootDirectory).toString().trim() !== value) throw new Error(`V13 requires repository-local ${key}=${value}.`);
  }
  ancestor(V13_BASE_COMMIT, candidateCommit);
  const blob = commit => path => v7CommittedFiles(commit, [path], rootDirectory).get(path);
  const drift = v13AppDrift(changedFiles(V13_BASE_COMMIT, candidateCommit, rootDirectory), blob(V13_BASE_COMMIT), blob(candidateCommit));
  if (drift.length) throw new Error(`V13 must not change the app or earlier records: ${drift.join(', ')}`);

  const sourceCheck = await readJson(V13_SOURCE_CHECK_PATH, rootDirectory);
  validateV13SourceCheck(sourceCheck, spec);
  ancestor(V13_BASE_COMMIT, sourceCheck.preparationCommit); ancestor(sourceCheck.preparationCommit, candidateCommit);
  if (!same(changedFiles(V13_BASE_COMMIT, sourceCheck.preparationCommit, rootDirectory).map(([, path]) => path).sort(), [...V13_PREPARATION_PATHS].sort())
      || changedFiles(sourceCheck.preparationCommit, candidateCommit, rootDirectory).some(([, path]) => V13_PREPARATION_PATHS.includes(path))) {
    throw new Error('V13 questions must be committed alone and stay unchanged after the source check.');
  }
  const receipt = await readJson(V13_RECEIPT_PATH, rootDirectory);
  validateV13Receipt(receipt);
  ancestor(receipt.checkedCommit, candidateCommit);
  if (!same(changedFiles(receipt.checkedCommit, candidateCommit, rootDirectory).map(([, path]) => path), [V13_RECEIPT_PATH])) {
    throw new Error('V13 files changed after the offline checks.');
  }
  const paths = v13RequiredPaths({ candidateCommit, rootDirectory });
  const committed = v7CommittedFiles(candidateCommit, paths, rootDirectory), files = [];
  for (const path of paths) {
    const bytes = await readFile(resolve(rootDirectory, path));
    if (!bytes.equals(committed.get(path))) throw new Error(`Uncommitted candidate bytes: ${path}`);
    files.push({ path, sha256: hash(bytes) });
  }
  return { candidateBaseCommit: V13_BASE_COMMIT, candidateCommit, preparationCommit: sourceCheck.preparationCommit,
    candidateTree: git(['rev-parse', `${candidateCommit}^{tree}`], rootDirectory).toString().trim(), files };
}
export async function verifyV13Binding(lock, spec, protocols, rootDirectory = root) {
  const candidate = await v13Candidate(lock.candidateCommit, spec, rootDirectory);
  if (!Object.entries(candidate).every(([key, value]) => same(lock[key], value)) || !same(lock.protocols, protocols)) {
    throw new Error('V13 lock no longer matches its candidate.');
  }
  const { files, ...identity } = candidate;
  return identity;
}

// Create-only records in shared Git metadata, so another checkout can't lock or run v13 again.
export function v13ReservationPath(kind, rootDirectory = root) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], rootDirectory).toString().trim();
  return resolve(common, 'cloudrag-acceptance', `${V13_SET_ID}-${kind}-reservation.json`);
}
async function reserve(kind, details, rootDirectory) {
  const path = v13ReservationPath(kind, rootDirectory);
  const record = { kind: `one-v13-${kind}`, ...details, reservedAt: new Date().toISOString(), retryPermitted: false };
  await mkdir(resolve(path, '..'), { recursive: true });
  try { await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' }); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`V13 ${kind} was already reserved. Keep the original attempt; there is no retry.`);
    throw error;
  }
  return record;
}
export async function reserveV13Freeze(identity, rootDirectory = root) {
  if (identity.setId !== V13_SET_ID || !COMMIT.test(identity.candidateCommit ?? '')) throw new Error('Invalid V13 freeze reservation.');
  await reserve('freeze', { identity }, rootDirectory);
}
export async function reserveV13Capture(identity, runLabel, rootDirectory = root) {
  if (identity.setId !== V13_SET_ID || !/^[a-f0-9]{64}$/.test(identity.freezeSha256 ?? '')
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(runLabel ?? '')) throw new Error('Invalid V13 capture reservation.');
  // A used label must fail before the only attempt is spent.
  try { await access(resolve(rootDirectory, 'evaluation/results', `acceptance-${runLabel}`)); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const record = await reserve('capture', { runLabel, identity }, rootDirectory);
    const path = resolve(rootDirectory, V13_CAPTURE_RESERVATION);
    await mkdir(resolve(path, '..'), { recursive: true });
    await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
    return;
  }
  throw new Error('That V13 run label already exists.');
}
export async function verifyV13CaptureReservation(localRecord, rootDirectory = root) {
  if (!same(JSON.parse(await readFile(v13ReservationPath('capture', rootDirectory), 'utf8')), localRecord)) throw new Error('V13 capture reservation changed.');
}

// Errors that can affect a single question. That question counts as not passed.
// Billing, key, model, service or transport errors would affect the rest too.
const ONE_QUESTION_ERRORS = new Set(['ANSWER_FAILED', 'GENERATION_TIMEOUT', 'REQUEST_TIMEOUT', 'API_RATE_LIMITED']);
export async function v13MayContinue(code, ready, { attempts = 5, pause = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  if (!ONE_QUESTION_ERRORS.has(code)) return false;
  // The readiness check isn't rate limited, so it can't show when the limit has passed.
  if (code === 'API_RATE_LIMITED') await pause(60_000);
  for (let attempt = 0; attempt < attempts; attempt++) {
    // The app reports itself as busy until it has let go of the failed question.
    try { await ready(); return true; } catch { await pause(2000); }
  }
  return false;
}
