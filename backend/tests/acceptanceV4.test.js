import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadBaseline, loadValidators } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, validateAcceptanceSpec,
  verifyFrozenFiles, verifyAcceptance, createReviewTemplate, createAcceptanceHttpTransport,
  captureAcceptanceSequence, safeAcceptanceTransportCode, writeNewJson, parseAcceptanceArguments } from '../src/evaluation/acceptance.js';
import { renderAnswer } from '../src/generation/grounding.js';

const SET_ID = 'answer-acceptance-v4';
const protocols = { answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.0.0',
  commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.0.0' };
const spec = () => ({ setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
  preparedOn: '2026-10-05', evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
  cases: [{ id: 'D01-test', question: 'Explain this new complete source contract.', expected: 'answered', risk: 'Omission',
    requiredEvidence: ['KNOWN'], required: [{ id: 'D01-R1', text: 'Keep the complete source contract.' }],
    forbidden: [{ id: 'D01-F1', text: 'Claim actual cloud state.' }] }] });
const selectedOptions = { setId: SET_ID, evidenceIds: ['KNOWN'] };
const lockFor = files => ({ setId: SET_ID, frozenOn: '2026-10-05', algorithm: 'sha256', files });
const validators = await loadValidators();
async function temporary(callback) {
  const parent = resolve(root, '.scratch'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-acceptance-v4-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent);
    assert.match(directory.slice(parent.length + 1), /^cloudrag-acceptance-v4-/);
    await rm(directory, { recursive: true, force: true });
  }
}

test('v4 uses its preparation date and binds both changed request protocols without extending historical shapes', () => {
  assert.deepEqual(validateAcceptanceSpec(spec(), selectedOptions), { cases: 1, criteria: 2 });
  assert.throws(() => validateAcceptanceSpec({ ...spec(), preparedOn: '2026-10-04' }, selectedOptions), /preparation metadata/);
  assert.throws(() => validateAcceptanceSpec({ ...spec(), humanReviewerCount: 1 }, selectedOptions), /preparation metadata/);
  const missingHumanCount = spec(); delete missingHumanCount.humanReviewerCount;
  assert.throws(() => validateAcceptanceSpec(missingHumanCount, selectedOptions), /preparation metadata/);
  assert.throws(() => validateAcceptanceSpec(spec(), { ...selectedOptions, setId: 'answer-acceptance-v3' }), /preparation metadata/);
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, protocols), protocols);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen context and command-request protocols/);
  for (const field of Object.keys(protocols)) {
    assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, [field]: 'changed' }), /frozen .*protocol/);
  }
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, commandRequestProtocol: 'command-request-1.0.0' }), /frozen .*protocol/);
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v1', { answerProtocol: 'source-selections-1.1.0' }),
    { answerProtocol: 'source-selections-1.1.0' });
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v2', protocols), { answerProtocol: protocols.answerProtocol });
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v3', { ...protocols, commandRequestProtocol: 'command-request-1.0.0' }),
    { answerProtocol: protocols.answerProtocol, answerContextProtocol: protocols.answerContextProtocol, commandRequestProtocol: 'command-request-1.0.0' });
});

test('v4 rejects normalized question inputs from all three prior sets, development, retrieval and broader synthetic history', async () => {
  const baseline = await loadBaseline(), history = await acceptanceQuestionHistory(SET_ID, baseline);
  const candidateOptions = { ...selectedOptions, ...history };
  const check = (question, pattern) => {
    const candidate = spec(); candidate.cases[0].question = ` \n${question.toUpperCase().replace(/\s+/g, '\n\t')}  `;
    assert.throws(() => validateAcceptanceSpec(candidate, candidateOptions), pattern);
  };
  for (const version of [1, 2, 3]) {
    const prior = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.json`), 'utf8'));
    for (const entry of prior.cases) check(entry.question, /Prior acceptance question reused/);
  }
  for (const path of ['evaluation/answer-quality-cases.json', 'evaluation/answer-quality-followup-cases.json',
    'evaluation/source-selection-final-cases.json']) {
    const prior = JSON.parse(await readFile(resolve(root, path), 'utf8'));
    for (const entry of prior.cases) check(entry.question, /Development question reused/);
  }
  for (const entry of baseline.benchmark.questions) check(entry.question, /Development question reused/);
  const synthetic = JSON.parse(await readFile(resolve(root, 'evaluation/synthetic-task-evaluation-v1.json'), 'utf8'));
  for (const entry of synthetic.cases.filter(entry => entry.kind === 'question')) check(entry.input.question, /Development question reused/);
  const third = await acceptanceQuestionHistory('answer-acceptance-v3', baseline);
  assert.equal(history.developmentQuestions.length, third.developmentQuestions.length + 18);
  assert.equal(history.priorAcceptanceQuestions.length, third.priorAcceptanceQuestions.length + 18);
});

test('v4 freeze inventory binds current runtime, literal corpus, all histories and request-policy evidence without private output', async () => {
  const paths = await acceptanceRequiredPaths(SET_ID), baseline = await loadBaseline();
  assert.equal(paths.length, new Set(paths).size); assert.deepEqual(paths, [...paths].sort());
  for (const path of ['backend/src/generation/observationRequest.js', 'backend/src/generation/commandRequest.js',
    'backend/tests/answerRequestPolicy.test.js', 'backend/tests/acceptanceV4.test.js',
    'backend/scripts/auditAnswerAcceptanceV4.js', 'backend/scripts/freezeAnswerAcceptanceV4.js',
    'backend/src/server/app.js', 'frontend/src/sse.js',
    '.gitattributes', 'frontend/.gitattributes', 'frontend/src/main.jsx', 'frontend/src/style.css', 'frontend/index.html',
    'evaluation/answer-acceptance-v1.lock.json', 'evaluation/answer-acceptance-v2.lock.json',
    'evaluation/answer-acceptance-v3.lock.json', 'evaluation/synthetic-task-evaluation-v1.lock.json',
    'docs/answer-request-policy-regressions-2026-10-05-1.json', 'docs/answer-request-policy-regressions-2026-10-05-2.json',
    'docs/answer-request-policy-regressions-2026-10-05-3.json', 'docs/answer-request-policy-regression-grades-2026-10-05.json',
    'docs/synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json', 'docs/answer-acceptance-v3-agent-grades-2026-10-04-1.json',
    'docs/openai-access-verification.json', 'docs/hosted-answer-results-replacement-2026-10-03-1.json',
    'docs/hosted-answer-results-nesting-fix-2026-10-03-1.json', 'docs/answer-quality-results-source-selection-regression.json',
    'config/tokenizer.json', 'config/embedding.local.json', 'config/qdrant.local.yaml', 'config/generation.openai.json',
    ...baseline.manifest.documents.map(entry => entry.localPath)]) assert.ok(paths.includes(path), path);
  assert.equal(paths.filter(path => path.startsWith('frontend/')).length, 11);
  for (const setId of ['answer-acceptance-v1', 'answer-acceptance-v2', 'answer-acceptance-v3', 'synthetic-task-evaluation-v1']) {
    const historical = JSON.parse(await readFile(resolve(root, `evaluation/${setId}.lock.json`), 'utf8'));
    for (const entry of historical.files.filter(entry => /^(?:docs|evaluation)\//.test(entry.path))) assert.ok(paths.includes(entry.path), entry.path);
  }
  for (const path of paths) assert.doesNotMatch(path, /(?:^|\/)(?:results|generated|dist|node_modules|\.env[^/]*)(?:\/|$)/);
  for (const path of ['evaluation/answer-acceptance-v4.lock.json', 'README.md', 'AGENTS.md']) assert.ok(!paths.includes(path));
});

test('v4 freeze rejects omission of each critical identity and preserves exact historic bytes', async () => temporary(async rootDirectory => {
  const requiredPaths = await acceptanceRequiredPaths(SET_ID);
  const files = [];
  for (const path of requiredPaths) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true });
    const bytes = Buffer.from(`pinned ${path}\r\n`);
    await writeFile(resolve(rootDirectory, path), bytes); files.push({ path, sha256: hash(bytes) });
  }
  const options = { rootDirectory, setId: SET_ID, requiredPaths }, lock = lockFor(files);
  const snapshots = await verifyFrozenFiles(lock, options);
  assert.equal(snapshots.length, requiredPaths.length);
  for (const omitted of ['backend/src/generation/observationRequest.js', 'backend/src/generation/commandRequest.js',
    'docs/answer-request-policy-regressions-2026-10-05-2.json', 'evaluation/synthetic-task-evaluation-v1.lock.json',
    'frontend/.gitattributes', 'frontend/src/sse.js']) {
    await assert.rejects(verifyFrozenFiles({ ...lock, files: files.filter(entry => entry.path !== omitted) }, options),
      error => error.message === `Missing frozen identity: ${omitted}`);
  }
  await assert.rejects(verifyFrozenFiles({ ...lock, frozenOn: '2026-10-04' }, options), /Invalid acceptance freeze/);
  const historical = snapshots.find(entry => entry.path === 'evaluation/answer-acceptance-v3.lock.json');
  assert.deepEqual(Buffer.from(historical.content, 'base64'), Buffer.from(`pinned ${historical.path}\r\n`));
  await writeFile(resolve(rootDirectory, historical.path), 'refreshed historical lock');
  await assert.rejects(verifyFrozenFiles(lock, options), /Frozen identity changed/);
}));

test('v4-only frontend and exact attribute paths preserve legacy rules and reject private or resolved escape paths', async () => temporary(async rootDirectory => {
  const paths = ['.gitattributes', 'frontend/.gitattributes', 'frontend/index.html', 'frontend/src/main.jsx', 'frontend/src/style.css'];
  const files = [];
  for (const path of paths) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), 'public\r\n');
    files.push({ path, sha256: hash('public\r\n') });
  }
  assert.equal((await verifyFrozenFiles(lockFor(files), { rootDirectory, setId: SET_ID })).length, paths.length);
  for (const path of paths) {
    await assert.rejects(verifyFrozenFiles({ setId: 'answer-acceptance-v3', frozenOn: '2026-10-04', algorithm: 'sha256',
      files: [{ path, sha256: hash('public\r\n') }] }, { rootDirectory, setId: 'answer-acceptance-v3' }), /Invalid frozen file path/);
  }
  for (const path of ['frontend/.env.local', 'frontend/.hidden/file.js', 'frontend/.gitkeep', 'frontend/src/.gitattributes',
    'backend/.gitattributes', '.gitconfig', '.gitattributes.json', 'frontend/../config/private.json', 'frontend/dist/index.html',
    'frontend/node_modules/file.js', 'frontend/credentials.json', 'evaluation/answer-acceptance-v4.lock.json']) {
    await assert.rejects(verifyFrozenFiles(lockFor([{ path, sha256: hash('public\r\n') }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  }
  await mkdir(resolve(rootDirectory, 'secrets')); await writeFile(resolve(rootDirectory, 'secrets/private.js'), 'public\r\n');
  await symlink(resolve(rootDirectory, 'secrets'), resolve(rootDirectory, 'frontend/linked'), 'junction');
  await assert.rejects(verifyFrozenFiles(lockFor([{ path: 'frontend/linked/private.js', sha256: hash('public\r\n') }]),
    { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
}));

test('historical v3 verification rejects candidate drift without refreshing its lock or protocol identity', async () => {
  const path = resolve(root, 'evaluation/answer-acceptance-v3.lock.json'), bytes = await readFile(path);
  await assert.rejects(verifyAcceptance('answer-acceptance-v3'), /Frozen identity changed/);
  assert.deepEqual(await readFile(path), bytes);
});

test('v4 transport retains complete original HTTP SSE, selector and usage before validated capture without semantic grades', async () => temporary(async directory => {
  const received = [], saved = [], selection = { selections: [{ sourceId: 'C1', atomId: 'P1' }] };
  const text = 'Complete fixture source paragraph.';
  const blocks = [{ text, citations: [{ sourceId: 'C1', quote: text }] }];
  const result = { status: 'answered', reason: '', blocks, answer: renderAnswer({ status: 'answered', blocks }),
    sources: [{ sourceId: 'C1', content: text }], elapsedMs: 2,
    usage: { inputTokens: 12, outputTokens: 3, cachedInputTokens: 0 }, cache: { hit: false } };
  const service = { info: { provider: 'test', model: 'fixture' }, async ready() { return { ready: true }; },
    async answer(question, { emit }) {
      received.push(question); await emit('status', { stage: 'retrieving' }); await emit('sources', { sources: result.sources });
      await emit('delta', { text: `${renderAnswer({ status: 'answered', blocks })}\n\n` }); await emit('done', result);
    } };
  const transport = await createAcceptanceHttpTransport({ service, inspectSelections: () => [selection] });
  try {
    assert.equal((await transport.ready()).httpStatus, 200);
    const candidate = spec(); candidate.cases.push({ ...candidate.cases[0], id: 'D02-test', question: 'A separate fixture question.', expected: 'answered' });
    const capture = await captureAcceptanceSequence(candidate, { transport, validators,
      onTransport: async (id, value) => { await writeNewJson(resolve(directory, `${id}-transport.json`), value); },
      onObservation: async value => {
        const raw = JSON.parse(await readFile(resolve(directory, `${value.id}-transport.json`), 'utf8'));
        assert.deepEqual(raw, value.transport); saved.push(value);
      } });
    assert.deepEqual(received, candidate.cases.map(entry => entry.question)); assert.deepEqual(saved, capture.cases);
    assert.equal(capture.complete, true);
    for (const observation of capture.cases) {
      assert.deepEqual(observation.selection, selection); assert.deepEqual(observation.result.usage, result.usage);
      assert.equal(observation.transport.route, '/api/chat'); assert.equal(observation.transport.httpStatus, 200);
      assert.equal(observation.transportPath, `cases/${observation.id}-transport.json`);
      assert.ok(observation.transport.rawBody.includes('event: done')); assert.equal(observation.mechanical.expectedStatusMatches, true);
      assert.equal(observation.grade, undefined); assert.equal(observation.claimSupport, undefined);
    }
    const ledger = createReviewTemplate(candidate);
    assert.equal(ledger.humanReviewerCount, 0); assert.equal(ledger.realParticipantCount, 0); assert.equal(ledger.independentAcceptance, false);
    assert.ok(ledger.cases.every(entry => entry.grade === 'unreviewed' && entry.status === 'unreviewed'));
  } finally { await transport.close(); }
}));

test('malformed v4 SSE is retained before decoder failure; capture stops once and marks later cases unexecuted', async () => temporary(async directory => {
  let calls = 0;
  const service = { async ready() { return { ready: true }; }, async answer(_question, { emit }) {
    calls++; await emit('done', { status: 'abstained', reason: 'Fixture abstention.', blocks: [], sources: [], elapsedMs: 1, answer: 'Wrong rendering.' });
  } };
  const transport = await createAcceptanceHttpTransport({ service });
  try {
    const candidate = spec(); candidate.cases.push({ ...candidate.cases[0], id: 'D02-test', question: 'Must stay unexecuted.' });
    const capture = await captureAcceptanceSequence(candidate, { transport, validators,
      onTransport: (id, value) => writeNewJson(resolve(directory, `${id}-transport.json`), value) });
    assert.equal(calls, 1); assert.equal(capture.complete, false); assert.equal(capture.stoppedBecause, 'INVALID_SSE');
    assert.equal(capture.cases[0].status, 'error'); assert.equal(capture.cases[1].status, 'unexecuted');
    const raw = JSON.parse(await readFile(resolve(directory, 'D01-test-transport.json'), 'utf8'));
    assert.ok(raw.rawBody.includes('Wrong rendering.')); assert.deepEqual(capture.cases[0].transport, raw);
    assert.equal(capture.cases[0].transportPath, 'cases/D01-test-transport.json');
    await assert.rejects(writeNewJson(resolve(directory, 'D01-test-transport.json'), { replacement: true }), { code: 'EEXIST' });
  } finally { await transport.close(); }
}));

test('v4 safe errors and trusted CLI cannot expose unknown diagnostics or select arbitrary runtime input', async () => {
  const candidate = spec(); candidate.cases.push({ ...candidate.cases[0], id: 'D02-test', question: 'Do not retry.' });
  let calls = 0;
  const capture = await captureAcceptanceSequence(candidate, { transport: { async request(question) {
    calls++; assert.equal(typeof question, 'string'); throw Object.assign(new Error('private fixture diagnostic'), { code: 'unknown-private-code' });
  } } });
  assert.equal(calls, 1); assert.equal(capture.stoppedBecause, 'CAPTURE_FAILED');
  assert.equal(JSON.stringify(capture).includes('private fixture'), false);
  assert.equal(safeAcceptanceTransportCode({ code: 'API_BILLING_BLOCKED', message: 'private diagnostic' }), 'API_BILLING_BLOCKED');
  assert.equal(safeAcceptanceTransportCode({ code: 'unknown', message: 'private diagnostic' }), 'CAPTURE_FAILED');
  assert.deepEqual(parseAcceptanceArguments(['--v4', 'capture', 'fresh-candidate']),
    { command: 'capture', label: 'fresh-candidate', setId: SET_ID });
  for (const args of [['--v4', '--v3', 'verify'], ['--v4', 'capture', 'fresh', '--retry'], ['--v4', 'capture', 'fresh', '--case', 'D01'],
    ['--v4', 'verify', 'config/generation.local.json'], ['--v4', '--provider', 'openai', 'capture', 'fresh'],
    ['--v4', 'capture', '../escape'], ['verify', '--v4']]) assert.throws(() => parseAcceptanceArguments(args), /Use \[--v2\|--v3\|--v4\|--v5\|--v6\]/);
});
