import { readFile, access, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { root, hash } from '../../scripts/validateBaseline.js';

export const V7_BASE_COMMIT = 'a3b64efb8eb74e0b70793dee92225eb2504a35fe';
export const V7_PREPARED_ON = '2026-10-09';
export const V7_PROTOCOLS = Object.freeze({ answerProtocol: 'source-selections-1.3.0',
  answerContextProtocol: 'document-scoped-context-1.1.0', commandRequestProtocol: 'command-request-1.2.0',
  observationRequestProtocol: 'observation-request-1.2.0' });
export const V7_PREPARATION_PATHS = Object.freeze([
  'evaluation/answer-acceptance-v7.json', 'docs/answer-quality-acceptance-v7.md',
  'evaluation/answer-acceptance-v7-review-template.json',
  'docs/answer-quality-acceptance-v7-offline-preparation-2026-10-09.json',
]);
export const V7_PREFLIGHT_PATH = 'docs/answer-quality-acceptance-v7-source-preflight-2026-10-09.json';
export const V7_CAPTURE_RESERVATION = 'evaluation/results/acceptance-v7-capture-reservation.json';
export const V7_WORKFLOW_PATHS = Object.freeze([
  'backend/src/evaluation/acceptanceV7.js', 'backend/src/evaluation/acceptanceV7Audit.js',
  'backend/scripts/freezeAnswerAcceptanceV7.js', 'backend/scripts/auditAnswerAcceptanceV7.js',
  'backend/tests/acceptanceV7.test.js',
]);
const placeholders = new Set(['backend/src/chunking/.gitkeep', 'backend/src/embeddings/.gitkeep',
  'backend/src/retrieval/.gitkeep']);
export const v7Git = (args, rootDirectory = root) => execFileSync('git', args,
  { cwd: rootDirectory, windowsHide: true, maxBuffer: 96 * 1024 * 1024 });

export function v7CommittedPaths(commit = V7_BASE_COMMIT, rootDirectory = root) {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('V7 requires an exact commit identity.');
  return v7Git(['ls-tree', '-r', '--name-only', '-z', commit], rootDirectory).toString().split('\0').filter(Boolean);
}

export function v7CommittedFiles(commit, paths, rootDirectory = root) {
  if (!/^[a-f0-9]{40}$/.test(commit) || paths.some(path => /[\r\n\0]/.test(path))) throw new Error('Invalid Git snapshot request.');
  const batch = execFileSync('git', ['cat-file', '--batch'], { cwd: rootDirectory, windowsHide: true,
    input: paths.map(path => `${commit}:${path}\n`).join(''), maxBuffer: 96 * 1024 * 1024 });
  const files = new Map(); let offset = 0;
  for (const path of paths) {
    const end = batch.indexOf(10, offset), match = batch.subarray(offset, end).toString().match(/^[a-f0-9]+ blob (\d+)$/);
    if (!match) throw new Error(`Missing committed file: ${path}`);
    const size = Number(match[1]);
    if (batch[end + 1 + size] !== 10) throw new Error('Invalid Git snapshot framing.');
    files.set(path, batch.subarray(end + 1, end + 1 + size)); offset = end + size + 2;
  }
  if (offset !== batch.length) throw new Error('Unexpected Git snapshot bytes.');
  return files;
}

// Derive the new inventory from the completed correction, not a historical lock.
// Root summaries stay editable after review; credentials and empty placeholders
// are outside this freeze. All public code/config/source/frontend/history bytes
// (including both generation profiles, tokenizer license and PS scripts) bind.
export function v7InventoryPath(path) {
  return !placeholders.has(path) && path !== 'evaluation/answer-acceptance-v7.lock.json'
    && (['.gitattributes', 'package.json', 'package-lock.json'].includes(path)
      || /^(?:backend|config|data|docs|evaluation|frontend)\//.test(path));
}
export function v7RequiredPaths({ candidateCommit = V7_BASE_COMMIT, rootDirectory = root } = {}) {
  return [...new Set([...v7CommittedPaths(V7_BASE_COMMIT, rootDirectory),
    ...v7CommittedPaths(candidateCommit, rootDirectory)].filter(v7InventoryPath)
    .concat(V7_PREPARATION_PATHS, V7_WORKFLOW_PATHS, V7_PREFLIGHT_PATH))].sort();
}

export function collectQuestionStrings(value, questions = new Set()) {
  if (Array.isArray(value)) for (const item of value) collectQuestionStrings(item, questions);
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
    if (key === 'question' && typeof item === 'string' && item.trim()) questions.add(item);
    else collectQuestionStrings(item, questions);
  }
  return [...questions];
}
export async function v7DevelopmentQuestionHistory() {
  const questions = new Set();
  for (const path of v7CommittedPaths().filter(path => /^(?:docs|evaluation)\/.*\.json$/.test(path))) {
    collectQuestionStrings(JSON.parse(await readFile(resolve(root, path), 'utf8')), questions);
  }
  return [...questions];
}

export function validateV7Composition(spec) {
  if (spec.cases.length !== 18 || spec.cases.filter(entry => entry.expected === 'answered').length !== 12
      || spec.cases.filter(entry => entry.expected === 'abstained').length !== 6
      || spec.cases.flatMap(entry => entry.required).length !== 36
      || spec.cases.flatMap(entry => entry.forbidden).length !== 18) {
    throw new Error('V7 requires 18 tasks, 12 answerable, six unsupported, 36 required and 18 forbidden criteria.');
  }
}

export function validateV7Preflight(preflight, spec, preparationFiles) {
  if (preflight?.kind !== 'offline-v7-source-preflight' || preflight.candidateBaseCommit !== V7_BASE_COMMIT
      || !/^[a-f0-9]{40}$/.test(preflight.agentAPreparationCommit ?? '')
      || preflight.approvedForFreeze !== true || preflight.candidateQuestionsProbed !== false
      || preflight.blankMetadataVerified !== true || !isDeepStrictEqual(preflight.protocols, V7_PROTOCOLS)
      || !isDeepStrictEqual(preflight.preparationFiles, preparationFiles)
      || preflight.humanReviewerCount !== 0 || preflight.realParticipantCount !== 0
      || preflight.independentAcceptance !== false || !Array.isArray(preflight.caseChecks)
      || !isDeepStrictEqual(preflight.caseChecks.map(entry => entry.id), spec.cases.map(entry => entry.id))
      || !preflight.caseChecks.every(entry => ['answerabilityVerified', 'criteriaVerified', 'noveltyVerified',
        'completeAtomsVerified', 'boundsVerified'].every(key => entry[key] === true))) {
    throw new Error('V7 requires the separate complete source preflight bound to Agent A preparation.');
  }
  const routes = preflight.routingDiagnostics;
  for (const [key, expected] of Object.entries({ intendedObservationCases: 'abstained',
    pairedDocumentationCases: 'answered', providerCoverageCases: 'abstained',
    positiveExampleCases: 'answered', noPositiveExampleCases: 'answered' })) {
    if (!Array.isArray(routes?.[key]) || new Set(routes[key]).size !== routes[key].length
        || !routes[key].every(id => spec.cases.some(entry => entry.id === id && entry.expected === expected))) {
      throw new Error('Invalid predeclared V7 routing diagnostics.');
    }
  }
}

export function assertV7BasePreserved(base, candidate) {
  const protectedPath = path => /^(?:backend\/src\/(?!evaluation\/)|backend\/schemas\/|config\/|data\/|frontend\/|docs\/|evaluation\/)/.test(path)
    || /^(?:backend\/scripts\/(?!answerAcceptance\.js$|(?:freeze|audit)AnswerAcceptanceV\d+\.js$)|backend\/tests\/(?!acceptance[^/]*\.test\.js$))/.test(path)
    || ['.gitattributes', 'package-lock.json'].includes(path);
  for (const [path, bytes] of base) if (protectedPath(path) && (!candidate.has(path) || !bytes.equals(candidate.get(path)))) {
    throw new Error(`Corrected base drift: ${path}`);
  }
  for (const path of candidate.keys()) if (/^(?:backend\/src\/(?!evaluation\/)|backend\/schemas\/|config\/|data\/|frontend\/)/.test(path)
      && !base.has(path)) throw new Error(`Unexpected runtime addition: ${path}`);
  if (base.has('package.json')) {
    const expected = base.get('package.json').toString('utf8')
      .replace('answerAcceptance.js --v6 verify', 'answerAcceptance.js --v7 verify')
      .replace('answerAcceptance.js --v6 prepare', 'answerAcceptance.js --v7 prepare');
    if (!candidate.get('package.json')?.equals(Buffer.from(expected))) throw new Error('Unexpected package bytes: only the two trusted V7 aliases may change.');
  }
}

export async function verifyV7CandidateFiles(candidateCommit, { rootDirectory = root, requireClean = false } = {}) {
  if (!/^[a-f0-9]{40}$/.test(candidateCommit ?? '')) throw new Error('V7 requires an exact candidate commit.');
  v7Git(['merge-base', '--is-ancestor', V7_BASE_COMMIT, candidateCommit], rootDirectory);
  if (v7Git(['config', '--local', '--get', 'core.autocrlf'], rootDirectory).toString().trim() !== 'false'
      || v7Git(['config', '--local', '--get', 'core.eol'], rootDirectory).toString().trim() !== 'lf') {
    throw new Error('V7 requires repository-local core.autocrlf=false and core.eol=lf.');
  }
  if (requireClean && v7Git(['status', '--porcelain=v1', '--untracked-files=all'], rootDirectory).length) {
    throw new Error('Commit the complete preparation and source preflight before the create-only V7 freeze.');
  }
  const basePaths = v7CommittedPaths(V7_BASE_COMMIT, rootDirectory), paths = v7CommittedPaths(candidateCommit, rootDirectory);
  // A new set/preflight can add docs, but none of the base history may drift.
  const candidateFiles = v7CommittedFiles(candidateCommit, paths, rootDirectory);
  assertV7BasePreserved(v7CommittedFiles(V7_BASE_COMMIT, basePaths, rootDirectory), candidateFiles);
  const requiredPaths = v7RequiredPaths({ candidateCommit, rootDirectory });
  const files = [];
  for (const path of requiredPaths) {
    const bytes = await readFile(resolve(rootDirectory, path));
    if (!bytes.equals(candidateFiles.get(path))) throw new Error(`Uncommitted literal candidate bytes: ${path}`);
    files.push({ path, sha256: hash(bytes) });
  }
  return { files, candidateBaseCommit: V7_BASE_COMMIT,
    candidateBaseTree: v7Git(['rev-parse', `${V7_BASE_COMMIT}^{tree}`], rootDirectory).toString().trim(),
    candidateCommit, candidateTree: v7Git(['rev-parse', `${candidateCommit}^{tree}`], rootDirectory).toString().trim() };
}

export function verifyV7AgentAPreparation(commit, candidateCommit) {
  v7Git(['merge-base', '--is-ancestor', V7_BASE_COMMIT, commit]);
  const changed = v7Git(['diff', '--name-only', '-z', V7_BASE_COMMIT, commit]).toString().split('\0').filter(Boolean).sort();
  if (!isDeepStrictEqual(changed, [...V7_PREPARATION_PATHS].sort())) throw new Error('Agent A commit crosses preparation ownership boundaries.');
  const prepared = v7CommittedFiles(commit, V7_PREPARATION_PATHS), integrated = v7CommittedFiles(candidateCommit, V7_PREPARATION_PATHS);
  if (!V7_PREPARATION_PATHS.every(path => prepared.get(path).equals(integrated.get(path)))) {
    throw new Error('Integrated preparation differs from Agent A final commit.');
  }
}

export async function reserveV7Capture(identity, runLabel, { rootDirectory = root } = {}) {
  if (identity.setId !== 'answer-acceptance-v7' || !/^[a-f0-9]{64}$/.test(identity.freezeSha256 ?? '')
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(runLabel ?? '')) throw new Error('Invalid V7 capture reservation.');
  try { await access(resolve(rootDirectory, 'evaluation/results', `acceptance-${runLabel}`));
    throw new Error('That acceptance run already exists; preserve it.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(resolve(rootDirectory, 'evaluation/results'), { recursive: true });
  const bytes = `${JSON.stringify({ kind: 'one-ordered-v7-capture-reservation', runLabel, identity,
    reservedAt: new Date().toISOString(), retryPermitted: false }, null, 2)}\n`;
  try { await writeFile(resolve(rootDirectory, V7_CAPTURE_RESERVATION), bytes, { flag: 'wx' }); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('V7 capture was already reserved. Preserve the original attempt; no retry or alternate run label.'); throw error; }
}
