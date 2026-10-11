import { readFile, access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { root, hash, selectEvidence } from '../../scripts/validateBaseline.js';
import { v7Git, v7CommittedPaths, v7CommittedFiles, collectQuestionStrings } from './acceptanceV7.js';

export const V8_BASE_COMMIT = 'f07c150c54884aa5bff9a338080549a383019a34';
export const V8_PREPARED_ON = '2026-10-11';
export const V8_PROTOCOLS = Object.freeze({ answerProtocol: 'source-selections-1.4.0',
  answerContextProtocol: 'document-scoped-context-1.1.0', commandRequestProtocol: 'command-request-1.2.0',
  observationRequestProtocol: 'observation-request-1.3.0' });
export const V8_PREPARATION_PATHS = Object.freeze([
  'evaluation/answer-acceptance-v8.json', 'docs/answer-quality-acceptance-v8.md',
  'evaluation/answer-acceptance-v8-review-template.json',
  'docs/answer-quality-acceptance-v8-offline-preparation-2026-10-11.json',
]);
export const V8_PREFLIGHT_PATH = 'docs/answer-quality-acceptance-v8-source-preflight-2026-10-11.json';
export const V8_OFFLINE_VERIFICATION_PATH = 'docs/answer-quality-acceptance-v8-offline-verification-2026-10-11.json';
export const V8_CAPTURE_RESERVATION = 'evaluation/results/acceptance-v8-capture-reservation.json';
export const V8_WORKFLOW_PATHS = Object.freeze([
  'backend/src/evaluation/acceptanceV8.js', 'backend/src/evaluation/acceptanceV8Audit.js',
  'backend/scripts/freezeAnswerAcceptanceV8.js', 'backend/scripts/auditAnswerAcceptanceV8.js',
  'backend/tests/acceptanceV8.test.js',
]);
// Exact reviewed evaluation-only allowlist delta. This cannot permit arbitrary
// changes to historical verifier branches under the existing module exception.
export const V8_ACCEPTANCE_MODULE_BASE_SHA256 = 'ca6acf7ab7481b328e5f5b73b56fbcb4181bfa223676e555d8a2bf0027ed4861';
export const V8_ACCEPTANCE_MODULE_SHA256 = 'b4476d14655d8066de337580c04ff0941f24feec3a3b7dfca2ebb1f0b7e14d3e';
export const v8Git = v7Git;
export const v8CommittedPaths = (commit = V8_BASE_COMMIT, directory = root) => v7CommittedPaths(commit, directory);
export const v8CommittedFiles = v7CommittedFiles;
const placeholders = new Set(['backend/src/chunking/.gitkeep', 'backend/src/embeddings/.gitkeep', 'backend/src/retrieval/.gitkeep']);
export function v8InventoryPath(path) {
  if (typeof path !== 'string' || path.includes('\\') || path.includes(':') || path.startsWith('/')
      || path.split('/').some(part => !part || ['.', '..', 'results', 'generated', 'dist', 'node_modules'].includes(part)
        || (part.startsWith('.') && part !== '.gitattributes') || /(?:^|[._-])(?:secrets?|credentials?)(?:[._-]|$)/i.test(part))) return false;
  return !placeholders.has(path) && path !== 'evaluation/answer-acceptance-v8.lock.json'
    && (['.gitattributes', 'package.json', 'package-lock.json'].includes(path)
      || /^(?:backend|config|data|docs|evaluation|frontend)\//.test(path));
}
export function v8RequiredPaths({ candidateCommit = V8_BASE_COMMIT, rootDirectory = root } = {}) {
  return [...new Set([...v8CommittedPaths(V8_BASE_COMMIT, rootDirectory),
    ...v8CommittedPaths(candidateCommit, rootDirectory)].filter(v8InventoryPath)
    .concat(V8_PREPARATION_PATHS, V8_WORKFLOW_PATHS, V8_PREFLIGHT_PATH, V8_OFFLINE_VERIFICATION_PATH))].sort();
}
// Machine-only novelty scan: return only question strings, never answer feedback.
export async function v8DevelopmentQuestionHistory() {
  const questions = new Set();
  const paths = v8CommittedPaths().filter(path => /^(?:docs|evaluation)\/.*\.json$/.test(path));
  const files = v8CommittedFiles(V8_BASE_COMMIT, paths);
  for (const bytes of files.values()) collectQuestionStrings(JSON.parse(bytes), questions);
  return [...questions];
}
export function validateV8Composition(spec) {
  if (spec.cases.length !== 18 || spec.cases.filter(entry => entry.expected === 'answered').length !== 12
      || spec.cases.filter(entry => entry.expected === 'abstained').length !== 6
      || spec.cases.flatMap(entry => entry.required).length !== 36
      || spec.cases.flatMap(entry => entry.forbidden).length !== 18) {
    throw new Error('V8 requires 18 tasks, 12 answerable, six unsupported, 36 required and 18 forbidden criteria.');
  }
}
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
export function validateV8Preflight(preflight, spec, preparationFiles, sourceEvidence) {
  const reviewer = preflight?.reviewer;
  if (preflight?.kind !== 'offline-v8-source-preflight' || preflight.preparedOn !== V8_PREPARED_ON
      || preflight.candidateBaseCommit !== V8_BASE_COMMIT || !/^[a-f0-9]{40}$/.test(preflight.preparationCommit ?? '')
      || preflight.approvedForFreeze !== true || preflight.candidateQuestionsProbed !== false
      || preflight.candidateResponsesInspected !== false || preflight.blankMetadataVerified !== true
      || !same(preflight.protocols, V8_PROTOCOLS) || !same(preflight.preparationFiles, preparationFiles)
      || preflight.humanReviewerCount !== 0 || preflight.realParticipantCount !== 0 || preflight.independentAcceptance !== false
      || preflight.ownerIndependenceVerification !== null || preflight.independenceAttestation !== null
      || !nonempty(reviewer?.id) || reviewer.role !== 'implementing-team-source-preflight' || reviewer.freshSession !== true
      || !['authoredQuestions', 'authoredRuntime', 'performedCapture', 'inspectedCandidateResponses'].every(key => reviewer[key] === false)
      || !Array.isArray(preflight.caseChecks) || !same(preflight.caseChecks.map(entry => entry.id), spec.cases.map(entry => entry.id))
      || !preflight.caseChecks.every((check, index) => ['answerabilityVerified', 'criteriaVerified', 'noveltyVerified',
        'completeAtomsVerified', 'ownershipVerified', 'boundsVerified'].every(key => check[key] === true)
        && Array.isArray(check.criterionChecks)
        && same(check.criterionChecks.map(item => item.id), [...spec.cases[index].required, ...spec.cases[index].forbidden].map(item => item.id))
        && check.criterionChecks.every(item => item.verified === true && nonempty(item.basis)))) {
    throw new Error('V8 requires a fresh separate complete source preflight bound to committed preparation.');
  }
  const labels = new Set(spec.cases.flatMap(entry => entry.requiredEvidence));
  if (!Array.isArray(preflight.sourceEvidence) || new Set(preflight.sourceEvidence.map(entry => entry.evidenceId)).size !== preflight.sourceEvidence.length
      || !preflight.sourceEvidence.every(entry => nonempty(entry.evidenceId) && /^[a-f0-9]{64}$/.test(entry.documentContentHash ?? '')
        && /^[a-f0-9]{64}$/.test(entry.sectionSha256 ?? ''))
      || ![...labels].every(label => preflight.sourceEvidence.some(entry => entry.evidenceId === label))
      || (sourceEvidence && !same(preflight.sourceEvidence.map(({ evidenceId, documentContentHash, sectionSha256 }) =>
        ({ evidenceId, documentContentHash, sectionSha256 })).sort((a, b) => a.evidenceId.localeCompare(b.evidenceId)),
        sourceEvidence.map(({ evidenceId, documentContentHash, sectionSha256 }) =>
          ({ evidenceId, documentContentHash, sectionSha256 })).sort((a, b) => a.evidenceId.localeCompare(b.evidenceId))))) {
    throw new Error('V8 preflight must bind complete pinned source identities for every required evidence section.');
  }
  const routes = preflight.routingDiagnostics;
  for (const [key, expected] of Object.entries({ intendedObservationCases: 'abstained', pairedDocumentationCases: 'answered',
    providerCoverageCases: 'abstained', positiveExampleCases: 'answered', noPositiveExampleCases: 'answered' })) {
    if (!Array.isArray(routes?.[key]) || new Set(routes[key]).size !== routes[key].length
        || !routes[key].every(id => spec.cases.some(entry => entry.id === id && entry.expected === expected))) {
      throw new Error('Invalid predeclared V8 routing diagnostics.');
    }
  }
}
export async function v8SourceEvidence(spec, baseline, rootDirectory = root) {
  const labels = new Set(spec.cases.flatMap(entry => entry.requiredEvidence));
  return Promise.all(baseline.registry.evidence.filter(entry => labels.has(entry.evidenceId)).map(async evidence => {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const bytes = await readFile(resolve(rootDirectory, document.localPath));
    if (hash(bytes) !== document.contentHash) throw new Error(`Pinned source drift: ${document.localPath}`);
    return { evidenceId: evidence.evidenceId, documentContentHash: document.contentHash,
      sectionSha256: hash(selectEvidence(bytes.toString('utf8'), evidence)) };
  }));
}
export function validateV8OfflineVerification(receipt, { preparationCommit, sourcePreflightSha256, requiredPaths } = {}) {
  if (receipt?.kind !== 'offline-v8-verification' || receipt.candidateBaseCommit !== V8_BASE_COMMIT
      || receipt.preparationCommit !== preparationCommit || receipt.sourcePreflightSha256 !== sourcePreflightSha256
      || !/^[a-f0-9]{40}$/.test(receipt.checkedCommit ?? '') || receipt.allRequiredOfflineChecksPassed !== true
      || receipt.literalVerification?.stagedBlobsVerified !== true || receipt.literalVerification?.cleanCheckoutVerified !== true
      || !Array.isArray(receipt.checks) || !['npm run validate', 'npm test', 'npm run build']
        .every(command => receipt.checks.some(check => check.command === command && check.passed === true))
      || !Array.isArray(receipt.files) || new Set(receipt.files.map(entry => entry.path)).size !== receipt.files.length
      || !receipt.files.every(entry => v8InventoryPath(entry.path) || ['README.md', 'AGENTS.md', '.env.example', '.gitignore'].includes(entry.path))
      || !receipt.files.every(entry => /^[a-f0-9]{64}$/.test(entry.sha256 ?? ''))
      || !(requiredPaths ?? []).filter(path => path !== V8_OFFLINE_VERIFICATION_PATH)
        .every(path => receipt.files.some(entry => entry.path === path))) {
    throw new Error('V8 requires completed offline validate/test/build and literal staged/clean-checkout verification receipt.');
  }
}
export async function verifyV8OfflineVerification(receipt, candidateCommit, options, rootDirectory = root) {
  validateV8OfflineVerification(receipt, options);
  v8Git(['merge-base', '--is-ancestor', V8_BASE_COMMIT, receipt.checkedCommit], rootDirectory);
  v8Git(['merge-base', '--is-ancestor', receipt.checkedCommit, candidateCommit], rootDirectory);
  const committed = v8CommittedFiles(receipt.checkedCommit, receipt.files.map(entry => entry.path), rootDirectory);
  for (const entry of receipt.files) {
    if (hash(committed.get(entry.path)) !== entry.sha256
        || (options.requiredPaths.includes(entry.path)
          && hash(await readFile(resolve(rootDirectory, entry.path))) !== entry.sha256)) throw new Error(`V8 verified offline bytes drift: ${entry.path}`);
  }
}
// These are the only existing test expectation changes needed for a new trusted
// CLI version. Historical fixtures/protocol/lock rejection assertions stay exact.
export function v8ExpectedHistoricalTest(path, bytes) {
  let text = bytes.toString('utf8').replaceAll("['--v8', 'verify']", "['--v9', 'verify']");
  if (path === 'backend/tests/acceptanceV7.test.js') text = text
    .replace("assert.equal(scripts['acceptance:verify'], 'node backend/scripts/answerAcceptance.js --v7 verify');",
      "assert.equal(scripts['acceptance:verify'], 'node backend/scripts/answerAcceptance.js --v8 verify');")
    .replace("assert.equal(scripts['acceptance:prepare'], 'node backend/scripts/answerAcceptance.js --v7 prepare');",
      "assert.equal(scripts['acceptance:prepare'], 'node backend/scripts/answerAcceptance.js --v8 prepare');");
  return Buffer.from(text);
}
const historicalTestExceptions = new Set(['backend/tests/acceptance.test.js', 'backend/tests/acceptanceV6.test.js', 'backend/tests/acceptanceV7.test.js']);
export function assertV8BasePreserved(base, candidate) {
  for (const [path, bytes] of base) {
    if (path === 'backend/src/evaluation/acceptance.js') {
      if (hash(bytes) !== V8_ACCEPTANCE_MODULE_BASE_SHA256 || !candidate.has(path)
          || hash(candidate.get(path)) !== V8_ACCEPTANCE_MODULE_SHA256) throw new Error('Unexpected acceptance module bytes: only the reviewed V8 allowlist delta is permitted.');
      continue;
    }
    if (path === 'README.md' || path === 'AGENTS.md') continue;
    const expected = path === 'package.json' ? Buffer.from(bytes.toString('utf8')
      .replace('answerAcceptance.js --v7 verify', 'answerAcceptance.js --v8 verify')
      .replace('answerAcceptance.js --v7 prepare', 'answerAcceptance.js --v8 prepare'))
      : historicalTestExceptions.has(path) ? v8ExpectedHistoricalTest(path, bytes) : bytes;
    if (!candidate.get(path)?.equals(expected)) throw new Error(`Corrected base drift: ${path}`);
  }
  for (const path of candidate.keys()) if (!base.has(path) && ![...V8_PREPARATION_PATHS, ...V8_WORKFLOW_PATHS, V8_PREFLIGHT_PATH].includes(path)
      && !/^(?:docs|evaluation)\//.test(path)) throw new Error(`Unexpected non-evaluation addition: ${path}`);
}
export async function verifyV8CandidateFiles(candidateCommit, { rootDirectory = root, requireClean = false } = {}) {
  if (!/^[a-f0-9]{40}$/.test(candidateCommit ?? '')) throw new Error('V8 requires an exact candidate commit.');
  v8Git(['merge-base', '--is-ancestor', V8_BASE_COMMIT, candidateCommit], rootDirectory);
  if (v8Git(['config', '--local', '--get', 'core.autocrlf'], rootDirectory).toString().trim() !== 'false'
      || v8Git(['config', '--local', '--get', 'core.eol'], rootDirectory).toString().trim() !== 'lf') {
    throw new Error('V8 requires repository-local core.autocrlf=false and core.eol=lf.');
  }
  if (requireClean && v8Git(['status', '--porcelain=v1', '--untracked-files=all'], rootDirectory).length) {
    throw new Error('Commit the complete preparation and source preflight before the create-only V8 freeze.');
  }
  const basePaths = v8CommittedPaths(V8_BASE_COMMIT, rootDirectory), paths = v8CommittedPaths(candidateCommit, rootDirectory);
  const candidateFiles = v8CommittedFiles(candidateCommit, paths, rootDirectory);
  assertV8BasePreserved(v8CommittedFiles(V8_BASE_COMMIT, basePaths, rootDirectory), candidateFiles);
  const files = [];
  for (const path of v8RequiredPaths({ candidateCommit, rootDirectory })) {
    const bytes = await readFile(resolve(rootDirectory, path));
    if (!bytes.equals(candidateFiles.get(path))) throw new Error(`Uncommitted literal candidate bytes: ${path}`);
    files.push({ path, sha256: hash(bytes) });
  }
  return { files, candidateBaseCommit: V8_BASE_COMMIT,
    candidateBaseTree: v8Git(['rev-parse', `${V8_BASE_COMMIT}^{tree}`], rootDirectory).toString().trim(),
    candidateCommit, candidateTree: v8Git(['rev-parse', `${candidateCommit}^{tree}`], rootDirectory).toString().trim() };
}
export function verifyV8Preparation(commit, candidateCommit, rootDirectory = root) {
  if (![commit, candidateCommit].every(value => /^[a-f0-9]{40}$/.test(value ?? ''))) throw new Error('V8 requires exact preparation/candidate commits.');
  v8Git(['merge-base', '--is-ancestor', V8_BASE_COMMIT, commit], rootDirectory);
  // Unlike a cherry-picked sibling commit, this remains verifiable in a fresh
  // single-branch clone containing only final published ancestry.
  v8Git(['merge-base', '--is-ancestor', commit, candidateCommit], rootDirectory);
  const changed = v8Git(['diff', '--name-only', '-z', V8_BASE_COMMIT, commit], rootDirectory).toString().split('\0').filter(Boolean).sort();
  if (!same(changed, [...V8_PREPARATION_PATHS].sort())) throw new Error('V8 preparation commit must contain exactly the four preparation files.');
  const prepared = v8CommittedFiles(commit, V8_PREPARATION_PATHS, rootDirectory);
  const integrated = v8CommittedFiles(candidateCommit, V8_PREPARATION_PATHS, rootDirectory);
  if (!V8_PREPARATION_PATHS.every(path => prepared.get(path).equals(integrated.get(path)))) throw new Error('V8 preparation bytes changed after commit.');
}
export function v8CommonReservationPath(kind, rootDirectory = root) {
  if (!['freeze', 'capture'].includes(kind)) throw new Error('Invalid V8 reservation kind.');
  const common = v8Git(['rev-parse', '--path-format=absolute', '--git-common-dir'], rootDirectory).toString().trim();
  return resolve(common, 'cloudrag-acceptance', `answer-acceptance-v8-${kind}-reservation.json`);
}
async function reserveCommon(kind, record, rootDirectory) {
  const path = v8CommonReservationPath(kind, rootDirectory);
  await mkdir(resolve(path, '..'), { recursive: true });
  try { await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' }); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`V8 ${kind} was already reserved in shared Git metadata. Preserve the original attempt; no retry, alternate label or cross-checkout reset.`);
    throw error;
  }
}
export async function reserveV8Freeze(identity, { rootDirectory = root } = {}) {
  if (identity.setId !== 'answer-acceptance-v8' || !/^[a-f0-9]{40}$/.test(identity.candidateCommit ?? '')) throw new Error('Invalid V8 freeze reservation.');
  await reserveCommon('freeze', { kind: 'one-v8-freeze-reservation', scope: 'git-common-dir', identity,
    reservedAt: new Date().toISOString(), retryPermitted: false }, rootDirectory);
}
export async function reserveV8Capture(identity, runLabel, { rootDirectory = root } = {}) {
  if (identity.setId !== 'answer-acceptance-v8' || !/^[a-f0-9]{64}$/.test(identity.freezeSha256 ?? '')
      || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(runLabel ?? '')) throw new Error('Invalid V8 capture reservation.');
  for (const path of [resolve(rootDirectory, 'evaluation/results', `acceptance-${runLabel}`), resolve(rootDirectory, V8_CAPTURE_RESERVATION)]) {
    try { await access(path); throw new Error('V8 capture/run reservation exists; preserve it without retry.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const record = { kind: 'one-ordered-v8-capture-reservation', scope: 'git-common-dir', runLabel, identity,
    reservedAt: new Date().toISOString(), retryPermitted: false };
  // Shared create-only write always wins before any local artifact/service.
  // Failure afterward consumes the reservation and remains a stopped attempt.
  await reserveCommon('capture', record, rootDirectory);
  await mkdir(resolve(rootDirectory, 'evaluation/results'), { recursive: true });
  await writeFile(resolve(rootDirectory, V8_CAPTURE_RESERVATION), `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
}
export async function verifyV8CaptureReservation(localRecord, { rootDirectory = root } = {}) {
  const shared = JSON.parse(await readFile(v8CommonReservationPath('capture', rootDirectory), 'utf8'));
  if (!same(shared, localRecord) || shared.retryPermitted !== false || shared.scope !== 'git-common-dir') throw new Error('V8 shared/local capture reservation drift.');
}
