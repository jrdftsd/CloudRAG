import { readFile, mkdir, realpath } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { root, hash, loadBaseline, validateBaseline, loadValidators, selectEvidence } from '../../scripts/validateBaseline.js';
import { verifyAcceptance, acceptanceQuestionHistory, createReviewTemplate, writeNewJson, safeCaptureErrorCode } from './acceptance.js';
import { chunkEvidence } from '../chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../chunking/tokenizer.js';
import { readSse } from '../../../frontend/src/sse.js';
import { renderAnswer } from '../generation/grounding.js';

export const SYNTHETIC_SET_ID = 'synthetic-task-evaluation-v1';
export const SYNTHETIC_PREPARED_ON = '2026-10-05';
export const SYNTHETIC_CHECKPOINT = '95b96acf68ecd57f79fece9bf1fe3233f0c2dcf8';
export const SYNTHETIC_PATHS = Object.freeze({
  set: 'evaluation/synthetic-task-evaluation-v1.json',
  lock: 'evaluation/synthetic-task-evaluation-v1.lock.json',
  rubric: 'docs/synthetic-task-evaluation-v1.md',
  template: 'evaluation/synthetic-task-evaluation-v1-review-template.json',
});
const NEW_PATHS = [SYNTHETIC_PATHS.set, SYNTHETIC_PATHS.rubric, SYNTHETIC_PATHS.template,
  'backend/src/evaluation/syntheticTasks.js', 'backend/scripts/syntheticTasks.js',
  'backend/tests/syntheticTasks.test.js', 'backend/scripts/auditSyntheticTasks.js'];
const ROUTES = Object.freeze({ question: '/api/chat', 'versioning-review': '/api/reviews/versioning',
  'public-access-review': '/api/reviews/public-access', 'retention-review': '/api/reviews/retention' });
const CONTRACTS = Object.freeze({ 'versioning-review': 'VersioningReview', 'public-access-review': 'PublicAccessReview',
  'retention-review': 'RetentionReview' });
const RULES = Object.freeze({ 'versioning-review': 'S3_VERSIONING_NO_RETURN_TO_UNVERSIONED',
  'public-access-review': 'S3_PUBLIC_ACCESS_PROJECT_REQUIREMENT', 'retention-review': 'S3_NONCURRENT_EXPIRATION_THRESHOLD' });
const CHECKPOINT_PLACEHOLDERS = new Set(['backend/src/chunking/.gitkeep',
  'backend/src/embeddings/.gitkeep', 'backend/src/retrieval/.gitkeep']);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const normalized = value => value.trim().replace(/\s+/g, ' ').toLowerCase();
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const fail = code => Object.assign(new Error(code), { code });

export function validateSyntheticSpec(spec, { evidenceIds = [], priorQuestions = [], validators } = {}) {
  if (spec?.setId !== SYNTHETIC_SET_ID || spec.kind !== 'frozen-synthetic-task-evaluation-candidate' ||
      spec.authoredBy !== 'implementing-agent-team' || spec.preparedOn !== SYNTHETIC_PREPARED_ON ||
      spec.evaluationStarted !== false || spec.humanReviewerCount !== 0 || spec.realParticipantCount !== 0 || !Array.isArray(spec.cases) || spec.cases.length !== 30) {
    throw new Error('Invalid synthetic-set preparation metadata or thirty-case bound.');
  }
  const known = new Set(evidenceIds), history = new Set(priorQuestions.map(normalized));
  const ids = new Set(), criteria = new Set(), questions = new Set(), inputs = new Set();
  const counts = { question: 0, 'versioning-review': 0, 'public-access-review': 0, 'retention-review': 0, answered: 0, abstained: 0 };
  for (const entry of spec.cases) {
    if (!/^(?:Q(?:0[1-9]|1[0-8])|[VPR]0[1-4])(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(entry.id ?? '') || entry.id.length > 100 || ids.has(entry.id) || !Object.hasOwn(ROUTES, entry.kind)) throw new Error('Invalid or duplicate synthetic case ID/kind.');
    ids.add(entry.id); counts[entry.kind]++;
    if (!entry.input || !entry.expected || typeof entry.expected !== 'object' || Array.isArray(entry.expected) || !nonempty(entry.expected.status)) throw new Error(`Missing synthetic input/expected status: ${entry.id}`);
    if (entry.kind === 'question') {
      if (Object.keys(entry.input).length !== 1 || !nonempty(entry.input.question) || entry.input.question.length > 2000 ||
          Object.keys(entry.expected).length !== 1 || !['answered', 'abstained'].includes(entry.expected.status)) throw new Error(`Invalid question contract: ${entry.id}`);
      const question = normalized(entry.input.question);
      if (history.has(question)) throw new Error(`Prior/development question reused: ${entry.id}`);
      if (questions.has(question)) throw new Error(`Duplicate normalized question: ${entry.id}`);
      questions.add(question); counts[entry.expected.status]++;
    } else {
      const name = CONTRACTS[entry.kind];
      if (!validators?.[`${name}Request`]?.(entry.input)) throw new Error(`Invalid documented-review request: ${entry.id}`);
      const key = `${entry.kind}:${JSON.stringify(Object.fromEntries(Object.entries(entry.input).sort()))}`;
      if (inputs.has(key)) throw new Error(`Duplicate documented-review input: ${entry.id}`);
      inputs.add(key);
      validateExpectedReview(entry);
    }
    if (!Array.isArray(entry.requiredEvidence) || new Set(entry.requiredEvidence).size !== entry.requiredEvidence.length ||
        (entry.kind === 'question' && entry.expected.status === 'answered' && !entry.requiredEvidence.length) ||
        entry.requiredEvidence.some(label => !known.has(label))) throw new Error(`Invalid registered evidence: ${entry.id}`);
    if (!Array.isArray(entry.required) || !entry.required.length || !Array.isArray(entry.forbidden)) throw new Error(`Missing synthetic criteria: ${entry.id}`);
    for (const criterion of [...entry.required, ...entry.forbidden]) {
      if (!nonempty(criterion.id) || criteria.has(criterion.id) || !nonempty(criterion.text)) throw new Error(`Duplicate or invalid synthetic criterion: ${entry.id}`);
      criteria.add(criterion.id);
    }
  }
  const order = [...Array.from({ length: 18 }, (_, i) => `Q${String(i + 1).padStart(2, '0')}`),
    ...['V', 'P', 'R'].flatMap(prefix => Array.from({ length: 4 }, (_, i) => `${prefix}0${i + 1}`))];
  if (!isDeepStrictEqual(spec.cases.map(entry => entry.id.split('-')[0]), order) || counts.question !== 18 || counts.answered !== 12 || counts.abstained !== 6 ||
      ['versioning-review', 'public-access-review', 'retention-review'].some(kind => counts[kind] !== 4) ||
      spec.cases.some(entry => entry.id[0] !== ({ question: 'Q', 'versioning-review': 'V', 'public-access-review': 'P', 'retention-review': 'R' })[entry.kind])) {
    throw new Error('Synthetic case composition/order differs from the predeclared thirty-case bound.');
  }
  return { cases: 30, criteria: criteria.size, questions: 18, answered: 12, abstained: 6, deterministicReviews: 12 };
}

function validateExpectedReview(entry) {
  const expected = entry.expected;
  const common = ['status', 'method', 'ruleId', 'ruleVersion', 'supportedProviderVersion', 'sourceIds', 'missingInformationCount'];
  const extra = entry.kind === 'versioning-review' ? [] : ['requirementOrigin', entry.kind === 'public-access-review' ? 'findings' : 'issues'];
  if (!isDeepStrictEqual(Object.keys(expected).sort(), [...common, ...extra].sort()) || expected.method !== 'documented_rule' ||
      expected.ruleId !== RULES[entry.kind] || expected.ruleVersion !== '1.0.0' || expected.supportedProviderVersion !== '6.66.0' ||
      !Number.isSafeInteger(expected.missingInformationCount) || expected.missingInformationCount < 0 ||
      !Array.isArray(expected.sourceIds) || expected.sourceIds.some(id => !/^(?:V1|P[12]|L[123])$/.test(id)) ||
      (extra.length && expected.requirementOrigin !== 'user_supplied')) throw new Error(`Invalid bounded expected review fields: ${entry.id}`);
  const statuses = entry.kind === 'versioning-review' ? ['restriction_detected', 'needs_information', 'unsupported_version', 'no_restriction_detected'] :
    entry.kind === 'public-access-review' ? ['requirement_conflict', 'requirement_met', 'needs_information', 'unsupported_version'] :
      ['requirement_gap', 'requirement_conflict', 'threshold_matches', 'needs_information', 'unsupported_version', 'unsupported_context'];
  if (!statuses.includes(expected.status)) throw new Error(`Invalid expected review status: ${entry.id}`);
  if (entry.kind === 'public-access-review' && (!Array.isArray(expected.findings) || expected.findings.some(finding =>
    !isDeepStrictEqual(Object.keys(finding).sort(), ['comparison', 'flag', 'proposedValue']) ||
    !['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets'].includes(finding.flag) ||
    ![true, false, null].includes(finding.proposedValue) || !['conflict', 'matches_requirement', 'unknown', 'not_evaluated'].includes(finding.comparison)))) {
    throw new Error(`Invalid expected public-access findings: ${entry.id}`);
  }
  if (entry.kind === 'retention-review' && (!Array.isArray(expected.issues) || expected.issues.some(issue =>
    !isDeepStrictEqual(Object.keys(issue).sort(), ['code', 'sourceIds']) || !['missing_noncurrent_block', 'day_mismatch', 'retained_newer_versions'].includes(issue.code) ||
    !Array.isArray(issue.sourceIds) || !issue.sourceIds.length || issue.sourceIds.some(id => !['L1', 'L2', 'L3'].includes(id))))) {
    throw new Error(`Invalid expected retention issues: ${entry.id}`);
  }
}

export const createSyntheticReviewTemplate = (spec, binding) => ({ ...createReviewTemplate(spec, binding), humanReviewerCount: 0 });

export function validateSyntheticCandidate(spec, identity) {
  const expected = { provider: identity.provider, model: identity.model, promptVersion: identity.promptVersion,
    selectionProtocol: identity.answerProtocol, commandProtocol: identity.commandRequestProtocol,
    contextProtocol: identity.answerContextProtocol, topK: identity.topK };
  if (!isDeepStrictEqual(spec.candidate, expected)) throw new Error('Synthetic candidate metadata differs from the verified unchanged v3 profile/protocols.');
}

function publicFrozenPath(rootDirectory, path) {
  const parts = typeof path === 'string' ? path.split('/') : [];
  const special = ['package.json', 'package-lock.json', '.gitattributes'].includes(path);
  const placeholder = CHECKPOINT_PLACEHOLDERS.has(path);
  const publicRoot = ['backend', 'config', 'data', 'docs', 'evaluation', 'frontend'].includes(parts[0]);
  if ((!special && (!publicRoot || parts.length < 2)) || path.includes('\\') || path.includes(':') || isAbsolute(path) ||
      (!special && parts.some(part => !part || (part.startsWith('.') && !(placeholder && part === '.gitkeep')))) ||
      parts.some(part => ['node_modules', 'secrets', 'credentials', 'results', 'dist'].includes(part.toLowerCase()) || /(?:^|[._-])(?:secrets?|credentials?)(?:[._-]|$)/i.test(part)) ||
      /\.(?:pem|key|pfx|p12|exe|dll)$/i.test(path) || path === SYNTHETIC_PATHS.lock ||
      (parts[0] === 'data' && parts[1] === 'generated')) throw new Error('Invalid public synthetic frozen path.');
  const absolute = resolve(rootDirectory, path), offset = relative(rootDirectory, absolute);
  if (isAbsolute(offset) || offset.startsWith('..')) throw new Error('Synthetic frozen file is outside the repository.');
  return absolute;
}

const git = (args, rootDirectory = root) => execFileSync('git', args, { cwd: rootDirectory, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
function checkpointInventory() {
  return git(['ls-tree', '-r', '--name-only', SYNTHETIC_CHECKPOINT]).toString('utf8').trim().split('\n').filter(path =>
    /^(?:backend|config|data|docs|evaluation|frontend)\//.test(path) || ['package.json', 'package-lock.json', '.gitattributes'].includes(path));
}
const isCheckpointRuntime = path => /^(?:backend|config|data|frontend)\//.test(path) || ['package.json', 'package-lock.json'].includes(path);
export function compareCheckpointBytes(path, working, committed) {
  if (working.equals(committed)) return { gitSha256: hash(committed), workingSha256: hash(working), conversion: null };
  const text = bytes => Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  if (path.startsWith('frontend/') && /\.(?:js|jsx|css|html|md|json)$/.test(path) &&
      Buffer.from(working.toString('utf8')).equals(working) && Buffer.from(committed.toString('utf8')).equals(committed) && text(working).equals(text(committed))) {
    return { gitSha256: hash(committed), workingSha256: hash(working), conversion: 'crlf-to-lf-only' };
  }
  throw new Error(`App runtime differs from checkpoint: ${path}`);
}

export async function verifySyntheticFrozenFiles(lock, { rootDirectory = root, requiredPaths = [], checkpointPaths = [],
  readCheckpoint = path => git(['cat-file', 'blob', `${SYNTHETIC_CHECKPOINT}:${path}`], rootDirectory) } = {}) {
  if (lock?.setId !== SYNTHETIC_SET_ID || lock.frozenOn !== SYNTHETIC_PREPARED_ON || lock.algorithm !== 'sha256' ||
      lock.checkpointCommit !== SYNTHETIC_CHECKPOINT || !Array.isArray(lock.files) || !lock.files.length || !Array.isArray(lock.checkpointFiles)) {
    throw new Error('Invalid synthetic freeze record.');
  }
  const paths = new Set(), snapshots = [], bytesByPath = new Map(), resolvedRoot = await realpath(rootDirectory);
  for (const entry of lock.files) {
    if (paths.has(entry.path) || !/^[a-f0-9]{64}$/.test(entry.sha256 ?? '')) throw new Error('Duplicate frozen path or invalid SHA-256.');
    const absolute = publicFrozenPath(rootDirectory, entry.path), resolvedPath = await realpath(absolute);
    publicFrozenPath(resolvedRoot, relative(resolvedRoot, resolvedPath).replaceAll('\\', '/'));
    const bytes = await readFile(resolvedPath);
    if (CHECKPOINT_PLACEHOLDERS.has(entry.path) && bytes.length !== 0) throw new Error('Checkpoint scaffold placeholders must remain empty.');
    if (hash(bytes) !== entry.sha256) throw new Error(`Synthetic frozen identity changed: ${entry.path}`);
    paths.add(entry.path); bytesByPath.set(entry.path, bytes);
    snapshots.push({ path: entry.path, sha256: entry.sha256, encoding: 'base64', content: bytes.toString('base64') });
  }
  for (const path of requiredPaths) if (!paths.has(path)) throw new Error(`Missing synthetic frozen identity: ${path}`);
  const proved = new Set();
  for (const record of lock.checkpointFiles) {
    if (!isCheckpointRuntime(record.path) || proved.has(record.path) || !bytesByPath.has(record.path)) throw new Error('Invalid or duplicate checkpoint runtime path.');
    const comparison = compareCheckpointBytes(record.path, bytesByPath.get(record.path), await readCheckpoint(record.path));
    if (!isDeepStrictEqual(record, { path: record.path, ...comparison })) throw new Error(`Checkpoint proof changed: ${record.path}`);
    proved.add(record.path);
  }
  for (const path of checkpointPaths) if (!proved.has(path)) throw new Error(`Missing unchanged checkpoint runtime proof: ${path}`);
  return snapshots;
}

async function preparationData() {
  const previous = await verifyAcceptance('answer-acceptance-v3');
  const baseline = await loadBaseline(), validators = await loadValidators();
  await validateBaseline(baseline, validators);
  const history = await acceptanceQuestionHistory('answer-acceptance-v3', baseline);
  const spec = await readJson(resolve(root, SYNTHETIC_PATHS.set));
  const summary = validateSyntheticSpec(spec, { validators, evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId),
    priorQuestions: [...history.developmentQuestions, ...history.priorAcceptanceQuestions, ...previous.spec.cases.map(entry => entry.question)] });
  validateSyntheticCandidate(spec, previous.identity);
  if (!isDeepStrictEqual(await readJson(resolve(root, SYNTHETIC_PATHS.template)), createSyntheticReviewTemplate(spec))) throw new Error('Frozen synthetic review template must be entirely blank and match the case/criterion order.');
  return { previous, baseline, validators, spec, summary };
}

export async function createSyntheticFreeze() {
  await preparationData();
  const paths = [...new Set([...checkpointInventory(), ...NEW_PATHS])].sort(), files = [], checkpointFiles = [];
  for (const path of paths) {
    publicFrozenPath(root, path);
    const bytes = await readFile(resolve(root, path));
    files.push({ path, sha256: hash(bytes) });
    if (isCheckpointRuntime(path) && !NEW_PATHS.includes(path)) checkpointFiles.push({ path,
      ...compareCheckpointBytes(path, bytes, git(['cat-file', 'blob', `${SYNTHETIC_CHECKPOINT}:${path}`])) });
  }
  const lock = { setId: SYNTHETIC_SET_ID, frozenOn: SYNTHETIC_PREPARED_ON, algorithm: 'sha256', checkpointCommit: SYNTHETIC_CHECKPOINT,
    files, checkpointFiles, limitations: 'Working bytes are frozen literally. Only recorded frontend CRLF/LF text conversions are allowed against the checkpoint; backend/config/data/package bytes must match exactly.' };
  await verifySyntheticFrozenFiles(lock, { requiredPaths: paths, checkpointPaths: checkpointInventory().filter(isCheckpointRuntime) });
  const freezeSha256 = await writeNewJson(resolve(root, SYNTHETIC_PATHS.lock), lock);
  return { lock, freezeSha256 };
}

export async function verifySyntheticTasks() {
  const prepared = await preparationData(), lockBytes = await readFile(resolve(root, SYNTHETIC_PATHS.lock));
  const lock = JSON.parse(lockBytes), inventory = checkpointInventory();
  const snapshots = await verifySyntheticFrozenFiles(lock, { requiredPaths: [...inventory, ...NEW_PATHS], checkpointPaths: inventory.filter(isCheckpointRuntime) });
  const setBytes = await readFile(resolve(root, SYNTHETIC_PATHS.set));
  if (hash(setBytes) !== lock.files.find(entry => entry.path === SYNTHETIC_PATHS.set)?.sha256) throw new Error('Synthetic set changed during verification.');
  const { countTokens } = await loadTokenCounter(), goldEvidence = [], chunks = [];
  for (const evidence of prepared.baseline.registry.evidence) {
    const document = prepared.baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8'), content = selectEvidence(markdown, evidence);
    goldEvidence.push({ evidenceId: evidence.evidenceId, documentId: document.documentId, sourceType: document.sourceType,
      headingPath: evidence.headingPath, canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision,
      documentContentHash: document.contentHash, sectionSha256: hash(content), content });
    chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: prepared.baseline.config, countTokens }));
  }
  return { ...prepared, lock, snapshots, goldEvidence, chunks, identity: { ...prepared.previous.identity,
    setId: SYNTHETIC_SET_ID, setSha256: hash(setBytes), freezeSha256: hash(lockBytes), checkpointCommit: SYNTHETIC_CHECKPOINT,
    previousAcceptanceSetId: prepared.previous.identity.setId, previousAcceptanceFreezeSha256: prepared.previous.identity.freezeSha256 } };
}

function sourcePacket(verified) {
  return { kind: 'frozen-synthetic-task-evaluation-evidence-packet', preparedAt: new Date().toISOString(), identity: verified.identity,
    set: verified.spec, freeze: verified.lock, fileSnapshots: verified.snapshots, goldEvidence: verified.goldEvidence,
    expectedChunks: verified.chunks, independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, decision: 'pending',
    limitations: 'Agent-authored, source-reviewed synthetic tasks. Gold and criteria are reviewer-only and are never passed to inference. No human participants or independent acceptance.' };
}
export async function reserveSyntheticRun(label, { rootDirectory = root } = {}) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) throw new Error('Provide a new simple synthetic run label.');
  const parent = resolve(rootDirectory, 'evaluation/results');
  await mkdir(parent, { recursive: true });
  const directory = resolve(parent, `synthetic-tasks-${label}`);
  try { await mkdir(directory); } catch (error) { if (error.code === 'EEXIST') throw new Error('That synthetic run already exists; use a new label.'); throw error; }
  return directory;
}
export async function prepareSyntheticTasks() {
  const verified = await verifySyntheticTasks(), directory = await reserveSyntheticRun('preparation-v1');
  await writeNewJson(resolve(directory, 'packet.json'), sourcePacket(verified));
  await writeNewJson(resolve(directory, 'review-template.json'), createSyntheticReviewTemplate(verified.spec));
  return { directory, summary: verified.summary };
}

export function projectReviewReport(result, expectedKeys) {
  const projected = {};
  for (const key of expectedKeys) projected[key] = key === 'sourceIds' ? result.sources.map(source => source.sourceId) :
    key === 'missingInformationCount' ? result.missingInformation.length :
      key === 'findings' ? result.findings.map(({ flag, proposedValue, comparison }) => ({ flag, proposedValue, comparison })) :
        key === 'issues' ? result.issues.map(({ code, sourceIds }) => ({ code, sourceIds })) : result[key];
  return projected;
}
export function compareExpected(entry, result) {
  const actual = entry.kind === 'question' ? { status: result.status } : projectReviewReport(result, Object.keys(entry.expected));
  return { matches: isDeepStrictEqual(actual, entry.expected), actual };
}
const SAFE_TRANSPORT_CODES = new Set(['HTTP_ERROR', 'INVALID_TRANSPORT', 'INVALID_SSE', 'INVALID_REPORT', 'INPUT_ECHO_MISMATCH',
  'REQUEST_TIMEOUT', 'ANSWER_FAILED', 'SERVICES_UNAVAILABLE', 'FROZEN_IDENTITY_CHANGED', 'READINESS_FAILED']);
export const sanitizedSyntheticCode = error => SAFE_TRANSPORT_CODES.has(error?.code) ? error.code : safeCaptureErrorCode(error);

export async function decodeSyntheticResponse(kind, response, validators) {
  if (response.status !== 200) throw fail('HTTP_ERROR');
  const contentType = response.headers.get('content-type') ?? '';
  const rawBody = await response.text();
  if (rawBody.length > 2_000_000) throw fail('INVALID_TRANSPORT');
  if (kind !== 'question') {
    if (!contentType.startsWith('application/json')) throw fail('INVALID_TRANSPORT');
    let result;
    try { result = JSON.parse(rawBody); } catch { throw fail('INVALID_REPORT'); }
    if (!validators[`${CONTRACTS[kind]}Report`](result)) throw fail('INVALID_REPORT');
    return { result, events: [], rawBody };
  }
  if (!contentType.startsWith('text/event-stream')) throw fail('INVALID_TRANSPORT');
  const events = [];
  try {
    for await (const frame of readSse(new Response(rawBody).body)) {
      if (frame.event === 'error') {
        const code = sanitizedSyntheticCode(frame.data);
        throw Object.assign(fail(code), { events: [...events, { event: 'error', data: { code } }] });
      }
      if (!['status', 'sources', 'delta', 'done'].includes(frame.event) || events.some(event => event.event === 'done')) throw fail('INVALID_SSE');
      events.push(frame);
    }
  } catch (error) { if (error.events || SAFE_TRANSPORT_CODES.has(error.code)) throw error; throw fail('INVALID_SSE'); }
  const terminal = events.filter(event => event.event === 'done');
  if (terminal.length !== 1) throw fail('INVALID_SSE');
  const result = terminal[0].data;
  if (!result || !validators.GeneratedAnswer({ status: result.status, reason: result.reason, blocks: result.blocks }) ||
      !Array.isArray(result.sources) || !Number.isFinite(result.elapsedMs) || result.elapsedMs < 0 || result.answer !== renderAnswer(result)) throw fail('INVALID_SSE');
  const delta = events.filter(event => event.event === 'delta');
  if (delta.some(event => typeof event.data?.text !== 'string') || (result.status === 'abstained' && delta.length) ||
      (result.status === 'answered' && delta.map(event => event.data.text).join('') !== result.blocks.map(block => `${renderAnswer({ status: 'answered', blocks: [block] })}\n\n`).join(''))) throw fail('INVALID_SSE');
  const sources = events.filter(event => event.event === 'sources');
  if (sources.length > 1 || (result.sources.length && (sources.length !== 1 || !isDeepStrictEqual(sources[0].data.sources, result.sources)))) throw fail('INVALID_SSE');
  return { result, events, rawBody };
}

export async function createSyntheticHttpTransport({ service, reviewService, publicAccessReviewService, retentionReviewService,
  inspectSelections = () => [] } = {}) {
  const { createApp } = await import('../server/app.js');
  const app = createApp(service, { reviewService, publicAccessReviewService, retentionReviewService });
  const server = await new Promise((resolveServer, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolveServer(listener));
    listener.once('error', reject);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    async ready() {
      const observations = [];
      for (const route of ['/api/ready', '/api/reviews/versioning/ready', '/api/reviews/public-access/ready', '/api/reviews/retention/ready']) {
        const response = await fetch(`${url}${route}`, { signal: AbortSignal.timeout(90_000) });
        let result; try { result = await response.json(); } catch { throw fail('READINESS_FAILED'); }
        if (response.status !== 200 || result.ready !== true) throw fail(sanitizedSyntheticCode(result));
        observations.push({ route, httpStatus: response.status, result });
      }
      return observations;
    },
    async request({ kind, input }, validators) {
      const started = performance.now();
      const route = ROUTES[kind];
      let response;
      try {
        response = await fetch(`${url}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input), signal: AbortSignal.timeout(90_000) });
        const decoded = await decodeSyntheticResponse(kind, response, validators);
        const selections = inspectSelections();
        if (selections.length > 1) throw fail('INVALID_SSE');
        return { ...decoded, ...(selections.length ? { selection: structuredClone(selections[0]) } : {}),
          transport: { route, httpStatus: response.status, contentType: response.headers.get('content-type'), elapsedMs: performance.now() - started, rawBody: decoded.rawBody } };
      } catch (error) {
        const code = error.name === 'TimeoutError' ? 'REQUEST_TIMEOUT' : sanitizedSyntheticCode(error);
        throw Object.assign(fail(code), { events: error.events, transport: { route, httpStatus: response?.status ?? null,
          contentType: response?.headers.get('content-type') ?? null, elapsedMs: performance.now() - started } });
      }
    },
    async close() {
      await new Promise(resolveClosed => { server.close(resolveClosed); server.closeAllConnections(); });
    },
  };
}

// The transport receives only validated input and route kind, never expected answers or gold.
export async function captureSyntheticSequence(spec, { transport, validators, resetSelections = () => {}, onObservation = async () => {} } = {}) {
  const observations = []; let stoppedBecause;
  for (const entry of spec.cases) {
    let observation;
    if (stoppedBecause) observation = { id: entry.id, kind: entry.kind, input: entry.input, expected: entry.expected, status: 'unexecuted', stoppedBecause };
    else {
      resetSelections();
      try {
        const response = await transport.request({ kind: entry.kind, input: structuredClone(entry.input) }, validators);
        if (entry.kind !== 'question' && !isDeepStrictEqual(response.result.input, entry.input)) throw fail('INPUT_ECHO_MISMATCH');
        const comparison = compareExpected(entry, response.result);
        const { rawBody: unusedRawBody, ...record } = response;
        observation = { id: entry.id, kind: entry.kind, input: entry.input, expected: entry.expected, status: 'observed', ...record,
          serverElapsedMs: response.result.elapsedMs, matchesExpected: comparison.matches,
          mechanical: { expectedProjection: comparison.actual, expectedFieldsMatch: comparison.matches, schemaValid: true,
            inputEchoMatches: entry.kind === 'question' ? null : true, terminalTransportValid: true } };
      } catch (error) {
        stoppedBecause = sanitizedSyntheticCode(error);
        observation = { id: entry.id, kind: entry.kind, input: entry.input, expected: entry.expected, status: 'error', code: stoppedBecause,
          ...(error.transport ? { transport: error.transport } : {}), ...(error.events ? { events: error.events } : {}) };
      }
    }
    await onObservation(observation); observations.push(observation);
  }
  return { cases: observations, complete: !stoppedBecause, ...(stoppedBecause ? { stoppedBecause } : {}) };
}

export async function captureSyntheticTasks(label) {
  const verified = await verifySyntheticTasks(), directory = await reserveSyntheticRun(label), caseDirectory = resolve(directory, 'cases');
  await mkdir(caseDirectory);
  await writeNewJson(resolve(directory, 'packet.json'), sourcePacket(verified));
  const capture = { kind: 'frozen-synthetic-task-evaluation-capture', runLabel: label, identity: verified.identity,
    startedAt: new Date().toISOString(), independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, decision: 'pending', complete: false, cases: [],
    limitations: 'One sequential HTTP pass using fresh application services/cache; no retries, fallback, subset or tuning. Mechanical checks do not grade semantics. Transport/server timing is not browser latency or p95.' };
  await writeNewJson(resolve(directory, 'started.json'), { ...capture, scheduledCaseIds: verified.spec.cases.map(entry => entry.id) });
  let transport, stage = 'readiness', selections = [];
  const save = observation => writeNewJson(resolve(caseDirectory, `${observation.id}.json`), observation);
  try {
    const [{ createAnswerService }, { createVersioningReviewService }, { createPublicAccessReviewService }, { createRetentionReviewService }] = await Promise.all([
      import('../generation/service.js'), import('../review/service.js'), import('../review/publicAccessService.js'), import('../review/retentionService.js')]);
    const service = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', inspectGeneration: async value => { selections.push(structuredClone(value)); } });
    transport = await createSyntheticHttpTransport({ service, reviewService: await createVersioningReviewService(),
      publicAccessReviewService: await createPublicAccessReviewService(), retentionReviewService: await createRetentionReviewService(), inspectSelections: () => selections });
    capture.readiness = await transport.ready(); stage = 'requests';
    Object.assign(capture, await captureSyntheticSequence(verified.spec, { transport, validators: verified.validators,
      resetSelections: () => { selections = []; }, onObservation: save }));
  } catch (error) {
    capture.stoppedBecause = sanitizedSyntheticCode(error); capture.failureStage = stage;
    if (!capture.cases.length) {
      for (const entry of verified.spec.cases) {
        const observation = { id: entry.id, kind: entry.kind, input: entry.input, expected: entry.expected, status: 'unexecuted', stoppedBecause: capture.stoppedBecause };
        await save(observation); capture.cases.push(observation);
      }
    }
  } finally { await transport?.close(); }
  try {
    const after = await verifySyntheticTasks();
    if (after.identity.freezeSha256 !== verified.identity.freezeSha256 || !isDeepStrictEqual(after.identity, verified.identity)) throw fail('FROZEN_IDENTITY_CHANGED');
    capture.postCaptureIdentityVerified = true;
  } catch {
    capture.complete = false; capture.postCaptureIdentityVerified = false; capture.stoppedBecause ??= 'FROZEN_IDENTITY_CHANGED';
  }
  capture.finishedAt = new Date().toISOString();
  const captureSha256 = await writeNewJson(resolve(directory, 'capture.json'), capture);
  await writeNewJson(resolve(directory, 'review-template.json'), createSyntheticReviewTemplate(verified.spec, { runLabel: label, captureSha256 }));
  return { directory, capture, captureSha256 };
}

export function parseSyntheticArguments(args) {
  const [command, label, ...extra] = args;
  if (extra.length || !['verify', 'freeze', 'prepare', 'capture'].includes(command) || (command !== 'capture' && label !== undefined) ||
      (command === 'capture' && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? ''))) {
    throw new Error('Use verify, freeze, prepare, or capture <new-label>. Files/profile are fixed; capture invokes the paid hosted provider.');
  }
  return { command, label };
}
