import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadBaseline, loadValidators } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, validateAcceptanceSpec,
  verifyFrozenFiles, verifyAcceptance, createReviewTemplate, createAcceptanceHttpTransport,
  captureAcceptanceSequence, writeNewJson, parseAcceptanceArguments } from '../src/evaluation/acceptance.js';
import { renderAnswer } from '../src/generation/grounding.js';

const SET_ID = 'answer-acceptance-v5';
const protocols = { answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.0.0',
  commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.1.0' };
const spec = () => ({ setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
  preparedOn: '2026-10-06', evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
  cases: [{ id: 'E01-test', question: 'Describe the independently requested indexed contract for this fixture.', expected: 'answered', risk: 'Omission',
    requiredEvidence: ['KNOWN'], required: [{ id: 'E01-R1', text: 'Include the complete requested source atom.' }],
    forbidden: [{ id: 'E01-F1', text: 'Invent actual observed state.' }] }] });
const selectedOptions = { setId: SET_ID, evidenceIds: ['KNOWN'] };
const lockFor = files => ({ setId: SET_ID, frozenOn: '2026-10-06', algorithm: 'sha256', files });
async function temporary(callback) {
  const parent = resolve(root, '.scratch'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-acceptance-v5-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent);
    assert.match(directory.slice(parent.length + 1), /^cloudrag-acceptance-v5-/);
    await rm(directory, { recursive: true, force: true });
  }
}

test('v5 binds observation 1.1 and new preparation metadata while preserving prior protocol and blank-ledger shapes', () => {
  assert.deepEqual(validateAcceptanceSpec(spec(), selectedOptions), { cases: 1, criteria: 2 });
  for (const metadata of [{ preparedOn: '2026-10-05' }, { humanReviewerCount: 1 }, { realParticipantCount: 1 }, { evaluationStarted: true }]) {
    assert.throws(() => validateAcceptanceSpec({ ...spec(), ...metadata }, selectedOptions), /preparation metadata/);
  }
  const missing = spec(); delete missing.humanReviewerCount;
  assert.throws(() => validateAcceptanceSpec(missing, selectedOptions), /preparation metadata/);
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, protocols), protocols);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen context and command-request protocols/);
  for (const field of Object.keys(protocols)) {
    assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, [field]: 'changed' }), /frozen .*protocol/);
  }
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, observationRequestProtocol: 'observation-request-1.0.0' }), /frozen observation-request protocol/);
  const fourthProtocols = { ...protocols, observationRequestProtocol: 'observation-request-1.0.0' };
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v4', fourthProtocols), fourthProtocols);
  assert.throws(() => acceptanceProtocolIdentity('answer-acceptance-v4'), /frozen context and command-request protocols/);
  const ledger = createReviewTemplate(spec());
  assert.equal(ledger.humanReviewerCount, 0); assert.equal(ledger.realParticipantCount, 0); assert.equal(ledger.independentAcceptance, false);
  assert.equal(ledger.ownerIndependenceVerification, null); assert.equal(ledger.reviewer.id, null);
  assert.equal(ledger.reviewer.independenceAttestation, null); assert.equal(ledger.decision, 'pending');
  assert.ok(ledger.cases.every(entry => entry.grade === 'unreviewed' && entry.status === 'unreviewed'));
  for (const version of [1, 2, 3]) {
    assert.equal(Object.hasOwn(createReviewTemplate({ ...spec(), setId: `answer-acceptance-v${version}` }), 'humanReviewerCount'), false);
  }
  assert.deepEqual(createReviewTemplate({ ...spec(), setId: 'answer-acceptance-v4' }), { ...ledger, setId: 'answer-acceptance-v4' });
});

test('v5 excludes normalized questions from all four prior sets, development, retrieval and synthetic question histories', async () => {
  const baseline = await loadBaseline(), history = await acceptanceQuestionHistory(SET_ID, baseline);
  const candidateOptions = { ...selectedOptions, ...history };
  const reject = (question, pattern) => {
    const candidate = spec(); candidate.cases[0].question = ` \n${question.toUpperCase().replace(/\s+/g, '\n\t')}  `;
    assert.throws(() => validateAcceptanceSpec(candidate, candidateOptions), pattern);
  };
  for (const version of [1, 2, 3, 4]) {
    const prior = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.json`), 'utf8'));
    for (const entry of prior.cases) reject(entry.question, /Prior acceptance question reused/);
  }
  for (const path of ['evaluation/answer-quality-cases.json', 'evaluation/answer-quality-followup-cases.json', 'evaluation/source-selection-final-cases.json']) {
    const prior = JSON.parse(await readFile(resolve(root, path), 'utf8'));
    for (const entry of prior.cases) reject(entry.question, /Development question reused/);
  }
  for (const entry of baseline.benchmark.questions) reject(entry.question, /Development question reused/);
  const synthetic = JSON.parse(await readFile(resolve(root, 'evaluation/synthetic-task-evaluation-v1.json'), 'utf8'));
  for (const entry of synthetic.cases.filter(entry => entry.kind === 'question')) reject(entry.input.question, /Development question reused/);
  const fourthHistory = await acceptanceQuestionHistory('answer-acceptance-v4', baseline);
  assert.deepEqual(history.developmentQuestions, fourthHistory.developmentQuestions);
  assert.equal(history.priorAcceptanceQuestions.length, fourthHistory.priorAcceptanceQuestions.length + 18);
});

test('v5 inventory pins published v4 and correction evidence while retaining exact legacy inventories and excluding future/private outputs', async () => {
  const paths = await acceptanceRequiredPaths(SET_ID), fourthPaths = await acceptanceRequiredPaths('answer-acceptance-v4');
  assert.equal(paths.length, new Set(paths).size); assert.deepEqual(paths, [...paths].sort());
  for (const path of fourthPaths) assert.ok(paths.includes(path), path);
  for (const path of ['evaluation/answer-acceptance-v5.json', 'evaluation/answer-acceptance-v5-review-template.json', 'docs/answer-quality-acceptance-v5.md',
    'backend/tests/acceptanceV5.test.js', 'backend/scripts/freezeAnswerAcceptanceV5.js', 'backend/scripts/auditAnswerAcceptanceV5.js',
    'docs/cleanup-observation-correction-2026-10-06.md', 'docs/cleanup-observation-correction-checks-2026-10-06.json',
    'docs/cleanup-observation-stopped-readiness-2026-10-06-1.json',
    'docs/cleanup-observation-regression-2026-10-06-1.json', 'docs/cleanup-observation-regression-grades-2026-10-06.json',
    'evaluation/answer-acceptance-v4.lock.json', 'docs/answer-acceptance-v4-results-agent-review-2026-10-05-1.json',
    'docs/answer-acceptance-v4-agent-review-a-2026-10-06-1.json', 'docs/answer-acceptance-v4-agent-review-b-2026-10-06-1.json',
    'docs/answer-acceptance-v4-agent-grades-2026-10-06-1.json', 'docs/answer-acceptance-v4-capture-audit-2026-10-05-1.json',
    'docs/answer-quality-acceptance-v4-preparation-2026-10-05.json', 'docs/answer-acceptance-v4-verification-2026-10-06.json',
    'docs/answer-acceptance-v4-publication-2026-10-06.md', 'docs/answer-acceptance-v4-publication-checks-2026-10-06.json']) assert.ok(paths.includes(path), path);
  for (const version of [1, 2, 3, 4]) {
    const historical = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.lock.json`), 'utf8'));
    for (const entry of historical.files.filter(entry => /^(?:docs|evaluation)\//.test(entry.path))) assert.ok(paths.includes(entry.path), entry.path);
  }
  assert.equal(paths.filter(path => path.startsWith('frontend/')).length, 11);
  for (const path of paths) assert.doesNotMatch(path, /(?:^|\/)(?:results|generated|dist|node_modules|\.env[^/]*)(?:\/|$)/);
  for (const path of ['evaluation/answer-acceptance-v5.lock.json', 'README.md', 'AGENTS.md', 'docs/answer-acceptance-v5-results-agent-review-2026-10-06-1.json']) assert.ok(!paths.includes(path));
});

test('v5 missing freeze identities fail visibly and literal historical commitments cannot be refreshed', async () => temporary(async rootDirectory => {
  const requiredPaths = await acceptanceRequiredPaths(SET_ID), files = [];
  for (const path of requiredPaths) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true });
    const bytes = Buffer.from(`frozen ${path}\r\n`);
    await writeFile(resolve(rootDirectory, path), bytes); files.push({ path, sha256: hash(bytes) });
  }
  const options = { rootDirectory, setId: SET_ID, requiredPaths }, lock = lockFor(files);
  const snapshots = await verifyFrozenFiles(lock, options);
  assert.equal(snapshots.length, requiredPaths.length);
  for (const path of ['backend/src/generation/observationRequest.js', 'evaluation/answer-acceptance-v4.lock.json',
    'docs/answer-acceptance-v4-agent-grades-2026-10-06-1.json', 'docs/cleanup-observation-regression-2026-10-06-1.json',
    'docs/cleanup-observation-stopped-readiness-2026-10-06-1.json',
    'frontend/.gitattributes', 'frontend/src/main.jsx', 'backend/scripts/auditAnswerAcceptanceV5.js']) {
    await assert.rejects(verifyFrozenFiles({ ...lock, files: files.filter(entry => entry.path !== path) }, options),
      error => error.message === `Missing frozen identity: ${path}`);
  }
  const history = snapshots.find(entry => entry.path === 'evaluation/answer-acceptance-v4.lock.json');
  assert.deepEqual(Buffer.from(history.content, 'base64'), Buffer.from(`frozen ${history.path}\r\n`));
  await writeFile(resolve(rootDirectory, history.path), 'rewritten commitment');
  await assert.rejects(verifyFrozenFiles(lock, options), /Frozen identity changed/);
  await assert.rejects(verifyFrozenFiles({ ...lock, frozenOn: '2026-10-05' }, options), /Invalid acceptance freeze/);
}));

test('v5 frontend snapshots keep exact path allowlisting and reject credentials, traversal, own-lock and resolved escapes', async () => temporary(async rootDirectory => {
  const bytes = Buffer.from('public literal bytes\r\n');
  const files = [];
  for (const path of ['.gitattributes', 'frontend/.gitattributes', 'frontend/index.html', 'frontend/src/main.jsx', 'frontend/src/style.css']) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
    files.push({ path, sha256: hash(bytes) });
  }
  assert.equal((await verifyFrozenFiles(lockFor(files), { rootDirectory, setId: SET_ID })).length, files.length);
  for (const path of ['frontend/.env.local', 'frontend/src/.gitattributes', 'backend/.gitattributes', '.gitconfig',
    'frontend/../config/private.json', 'frontend/dist/index.html', 'frontend/credentials.json', 'evaluation/answer-acceptance-v5.lock.json']) {
    await assert.rejects(verifyFrozenFiles(lockFor([{ path, sha256: hash(bytes) }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  }
  await mkdir(resolve(rootDirectory, 'secrets')); await writeFile(resolve(rootDirectory, 'secrets/fixture.js'), bytes);
  await symlink(resolve(rootDirectory, 'secrets'), resolve(rootDirectory, 'frontend/linked'), 'junction');
  await assert.rejects(verifyFrozenFiles(lockFor([{ path: 'frontend/linked/fixture.js', sha256: hash(bytes) }]),
    { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
}));

test('v5 shares original-transport-first capture, stops on malformed SSE and keeps later cases unexecuted without grading', async () => temporary(async directory => {
  const validators = await loadValidators(), received = [];
  const text = 'A complete pinned fixture source atom.', blocks = [{ text, citations: [{ sourceId: 'C1', quote: text }] }];
  const result = { status: 'answered', reason: '', blocks, answer: renderAnswer({ status: 'answered', blocks }),
    sources: [{ sourceId: 'C1', content: text }], elapsedMs: 2, cache: { hit: false },
    usage: { inputTokens: 14, outputTokens: 3, cachedInputTokens: 0 } };
  const service = { async ready() { return { ready: true }; }, async answer(question, { emit }) {
    received.push(question);
    if (received.length === 1) {
      await emit('sources', { sources: result.sources });
      await emit('delta', { text: `${result.answer}\n\n` }); await emit('done', result);
    } else await emit('done', { status: 'abstained', reason: 'Fixture abstention.', blocks: [], sources: [], elapsedMs: 1, answer: 'Malformed rendering.' });
  } };
  const transport = await createAcceptanceHttpTransport({ service });
  const candidate = spec();
  candidate.cases.push({ ...candidate.cases[0], id: 'E02-test', question: 'A separate malformed fixture.' },
    { ...candidate.cases[0], id: 'E03-test', question: 'This request must remain unexecuted.' });
  try {
    const capture = await captureAcceptanceSequence(candidate, { transport, validators,
      onTransport: (id, value) => writeNewJson(resolve(directory, `${id}-transport.json`), value),
      onObservation: async observation => {
        if (observation.status === 'unexecuted') return;
        const saved = JSON.parse(await readFile(resolve(directory, `${observation.id}-transport.json`), 'utf8'));
        assert.deepEqual(saved, observation.transport);
      } });
    assert.deepEqual(received, candidate.cases.slice(0, 2).map(entry => entry.question));
    assert.equal(capture.complete, false); assert.equal(capture.stoppedBecause, 'INVALID_SSE');
    assert.deepEqual(capture.cases.map(entry => entry.status), ['observed', 'error', 'unexecuted']);
    assert.deepEqual(capture.cases[0].result, result);
    assert.ok(capture.cases[1].transport.rawBody.includes('Malformed rendering.'));
    assert.equal(capture.cases[1].transportPath, 'cases/E02-test-transport.json');
    for (const entry of capture.cases) assert.equal(entry.grade, undefined);
    await assert.rejects(writeNewJson(resolve(directory, 'E02-test-transport.json'), { replacement: true }), { code: 'EEXIST' });
  } finally { await transport.close(); }
}));

test('v4 verification exposes candidate drift and v5 CLI offers no retry, case, provider, profile or path controls', async () => {
  const path = resolve(root, 'evaluation/answer-acceptance-v4.lock.json'), bytes = await readFile(path);
  await assert.rejects(verifyAcceptance('answer-acceptance-v4'), /Frozen identity changed/);
  assert.deepEqual(await readFile(path), bytes);
  for (const args of [['--v5', 'capture', 'fresh', '--retry'], ['--v5', 'capture', 'fresh', '--case', 'E01'],
    ['--v5', '--v4', 'verify'], ['--v5', 'verify', 'config/generation.openai.json'],
    ['--v5', '--provider', 'openai', 'capture', 'fresh'], ['--v5', 'capture', '../escape'], ['verify', '--v5']]) {
    assert.throws(() => parseAcceptanceArguments(args), /Use \[--v2\|--v3\|--v4\|--v5\|--v6\]/);
  }
});
