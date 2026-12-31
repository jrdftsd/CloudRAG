import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, validateAcceptanceSpec,
  verifyFrozenFiles, verifyAcceptance, createReviewTemplate, captureAcceptanceSequence,
  writeNewJson, parseAcceptanceArguments } from '../src/evaluation/acceptance.js';
import { inspectSavedV6Context } from '../scripts/auditAnswerAcceptanceV6.js';

const SET_ID = 'answer-acceptance-v6';
const protocols = { answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.1.0',
  commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.1.0' };
const fixture = () => ({ setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
  preparedOn: '2026-10-08', evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
  cases: [{ id: 'F01-fixture', question: 'Describe a distinct complete fixture source contract.', expected: 'answered', risk: 'Omission',
    requiredEvidence: ['KNOWN'], required: [{ id: 'F01-R1', text: 'Preserve the requested complete atom.' }],
    forbidden: [{ id: 'F01-F1', text: 'Infer deployed state.' }] }] });
const selectedOptions = { setId: SET_ID, evidenceIds: ['KNOWN'] };
const lockFor = files => ({ setId: SET_ID, frozenOn: '2026-10-08', algorithm: 'sha256', files });
async function temporary(callback) {
  const parent = resolve(root, '.scratch'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-acceptance-v6-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent);
    assert.match(directory.slice(parent.length + 1), /^cloudrag-acceptance-v6-/);
    await rm(directory, { recursive: true, force: true });
  }
}

test('v6 preparation binds changed context and unchanged request/selection protocols without rewriting historical identities', () => {
  assert.deepEqual(validateAcceptanceSpec(fixture(), selectedOptions), { cases: 1, criteria: 2 });
  for (const changed of [{ preparedOn: '2026-10-06' }, { humanReviewerCount: 1 }, { realParticipantCount: 1 }, { evaluationStarted: true }]) {
    assert.throws(() => validateAcceptanceSpec({ ...fixture(), ...changed }, selectedOptions), /preparation metadata/);
  }
  const missing = fixture(); delete missing.humanReviewerCount;
  assert.throws(() => validateAcceptanceSpec(missing, selectedOptions), /preparation metadata/);
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, protocols), protocols);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen answer protocol/);
  for (const field of Object.keys(protocols)) {
    assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, [field]: 'changed' }), /frozen .*protocol/);
  }
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...protocols, answerContextProtocol: 'document-scoped-context-1.0.0' }), /frozen context/);
  for (const version of [3, 4, 5]) {
    const historical = { ...protocols, answerContextProtocol: 'document-scoped-context-1.0.0',
      ...(version === 3 ? { commandRequestProtocol: 'command-request-1.0.0' } : {}),
      ...(version === 4 ? { observationRequestProtocol: 'observation-request-1.0.0' } : {}) };
    const expected = version === 3 ? { answerProtocol: historical.answerProtocol, answerContextProtocol: historical.answerContextProtocol,
      commandRequestProtocol: historical.commandRequestProtocol } : historical;
    assert.deepEqual(acceptanceProtocolIdentity(`answer-acceptance-v${version}`, historical), expected);
    assert.throws(() => acceptanceProtocolIdentity(`answer-acceptance-v${version}`), /frozen answer protocol/);
  }
});

test('v6 excludes normalized reuse across all five prior sets and development/retrieval/synthetic questions', async () => {
  const baseline = await loadBaseline(), history = await acceptanceQuestionHistory(SET_ID, baseline);
  const reject = (question, pattern) => {
    const spec = fixture(); spec.cases[0].question = ` \n${question.toUpperCase().replace(/\s+/g, '\n\t')} `;
    assert.throws(() => validateAcceptanceSpec(spec, { ...selectedOptions, ...history }), pattern);
  };
  for (const version of [1, 2, 3, 4, 5]) {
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
  const fifthHistory = await acceptanceQuestionHistory('answer-acceptance-v5', baseline);
  assert.deepEqual(history.developmentQuestions, fifthHistory.developmentQuestions);
  assert.equal(history.priorAcceptanceQuestions.length, fifthHistory.priorAcceptanceQuestions.length + 18);
});

test('v6 inventory adds the targeting candidate and complete V5 history while preserving all older required inventories', async () => {
  const paths = await acceptanceRequiredPaths(SET_ID), fifthPaths = await acceptanceRequiredPaths('answer-acceptance-v5');
  assert.equal(paths.length, new Set(paths).size); assert.deepEqual(paths, [...paths].sort());
  for (const path of fifthPaths) assert.ok(paths.includes(path), path);
  for (const path of ['backend/src/generation/answerContextTargets.js', 'backend/tests/answerContextTargets.test.js',
    'backend/tests/acceptanceV6.test.js', 'backend/scripts/freezeAnswerAcceptanceV6.js', 'backend/scripts/auditAnswerAcceptanceV6.js',
    'docs/requested-document-context-correction-2026-10-08.md', 'docs/requested-document-context-correction-checks-2026-10-08.json',
    'docs/requested-document-context-regression-2026-10-08-1.json', 'docs/requested-document-context-regression-grades-2026-10-08.json',
    'evaluation/answer-acceptance-v5.lock.json', 'docs/answer-quality-acceptance-v5-preparation-2026-10-06.json',
    'docs/answer-acceptance-v5-results-agent-review-2026-10-06-1.json', 'docs/answer-acceptance-v5-agent-review-a-2026-10-06-1.json',
    'docs/answer-acceptance-v5-agent-review-b-2026-10-06-1.json', 'docs/answer-acceptance-v5-agent-grades-2026-10-06-1.json',
    'docs/answer-acceptance-v5-capture-audit-2026-10-06-1.json', 'docs/answer-acceptance-v5-agent-review-2026-10-06.md',
    'docs/answer-acceptance-v5-verification-2026-10-06.json', 'docs/answer-acceptance-v5-publication-2026-10-08.md',
    'docs/answer-acceptance-v5-publication-checks-2026-10-08.json']) assert.ok(paths.includes(path), path);
  for (const [version, count] of [[1, 17], [2, 28], [3, 42], [4, 233], [5, 255]]) {
    assert.equal((await acceptanceRequiredPaths(`answer-acceptance-v${version}`)).length, count);
    const lock = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.lock.json`), 'utf8'));
    for (const file of lock.files.filter(entry => /^(?:docs|evaluation)\//.test(entry.path))) assert.ok(paths.includes(file.path), file.path);
  }
  assert.equal(paths.filter(path => path.startsWith('frontend/')).length, 11);
  for (const path of paths) assert.doesNotMatch(path, /(?:^|\/)(?:results|generated|dist|node_modules|\.env[^/]*)(?:\/|$)/);
  for (const path of ['evaluation/answer-acceptance-v6.lock.json', 'README.md', 'AGENTS.md',
    'docs/answer-acceptance-v6-results-agent-review-2026-10-08-1.json']) assert.ok(!paths.includes(path), path);
});

test('v6 freeze fails on missing target/history identities and preserves literal historical commitments', async () => temporary(async rootDirectory => {
  const requiredPaths = await acceptanceRequiredPaths(SET_ID), files = [];
  for (const path of requiredPaths) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true });
    const bytes = Buffer.from(`literal ${path}\r\n`); await writeFile(resolve(rootDirectory, path), bytes);
    files.push({ path, sha256: hash(bytes) });
  }
  const options = { rootDirectory, setId: SET_ID, requiredPaths }, lock = lockFor(files);
  const snapshots = await verifyFrozenFiles(lock, options);
  assert.equal(snapshots.length, requiredPaths.length);
  for (const path of ['backend/src/generation/answerContextTargets.js', 'backend/tests/answerContextTargets.test.js',
    'evaluation/answer-acceptance-v5.lock.json', 'docs/answer-acceptance-v5-results-agent-review-2026-10-06-1.json',
    'docs/answer-acceptance-v5-publication-checks-2026-10-08.json', 'docs/requested-document-context-regression-2026-10-08-1.json']) {
    await assert.rejects(verifyFrozenFiles({ ...lock, files: files.filter(file => file.path !== path) }, options),
      error => error.message === `Missing frozen identity: ${path}`);
  }
  const historical = snapshots.find(file => file.path === 'evaluation/answer-acceptance-v5.lock.json');
  assert.deepEqual(Buffer.from(historical.content, 'base64'), Buffer.from(`literal ${historical.path}\r\n`));
  await writeFile(resolve(rootDirectory, historical.path), 'refreshed history');
  await assert.rejects(verifyFrozenFiles(lock, options), /Frozen identity changed/);
  await assert.rejects(verifyFrozenFiles({ ...lock, frozenOn: '2026-10-06' }, options), /Invalid acceptance freeze/);
}));

test('v6 literal frontend allowlisting rejects credentials, paths, own lock and resolved escapes', async () => temporary(async rootDirectory => {
  const bytes = Buffer.from('literal frontend\r\n'), files = [];
  for (const path of ['.gitattributes', 'frontend/.gitattributes', 'frontend/index.html', 'frontend/src/main.jsx', 'frontend/src/style.css']) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
    files.push({ path, sha256: hash(bytes) });
  }
  assert.equal((await verifyFrozenFiles(lockFor(files), { rootDirectory, setId: SET_ID })).length, 5);
  for (const path of ['frontend/.env.local', 'backend/.gitattributes', 'frontend/src/.gitattributes', '.gitconfig',
    'frontend/../config/private.json', 'frontend/dist/index.html', 'frontend/credentials.json', 'evaluation/answer-acceptance-v6.lock.json']) {
    await assert.rejects(verifyFrozenFiles(lockFor([{ path, sha256: hash(bytes) }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  }
  await mkdir(resolve(rootDirectory, 'secrets')); await writeFile(resolve(rootDirectory, 'secrets/fixture.js'), bytes);
  await symlink(resolve(rootDirectory, 'secrets'), resolve(rootDirectory, 'frontend/linked'), 'junction');
  await assert.rejects(verifyFrozenFiles(lockFor([{ path: 'frontend/linked/fixture.js', sha256: hash(bytes) }]),
    { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
}));

test('v6 recorder keeps question-only transport input, retained transport and wrong-status observations without semantic grading', async () => temporary(async directory => {
  const received = [], order = [], spec = fixture();
  spec.cases.push({ ...spec.cases[0], id: 'F02-fixture', question: 'A safe fixture error.', expected: 'abstained' },
    { ...spec.cases[0], id: 'F03-fixture', question: 'A fixture that stays unexecuted.' });
  const result = { status: 'abstained', reason: 'Fixture result intentionally mismatches expected status.', blocks: [], sources: [], elapsedMs: 1 };
  const transport = { async request(question, _validators, { onTransport }) {
    assert.equal(typeof question, 'string'); received.push(question);
    const retained = { route: '/api/chat', httpStatus: 200, contentType: 'text/event-stream', rawBody: 'retained fixture transport', elapsedMs: 2 };
    await onTransport(retained); order.push('transport');
    if (received.length === 2) throw Object.assign(new Error('private fixture detail'), { code: 'API_MODEL_UNAVAILABLE', transport: retained });
    return { result, transport: retained, events: [], wrapperElapsedMs: 2 };
  } };
  const capture = await captureAcceptanceSequence(spec, { transport,
    onTransport: (id, value) => writeNewJson(resolve(directory, `${id}-transport.json`), value),
    onObservation: async observation => {
      if (observation.status !== 'unexecuted') {
        const retained = JSON.parse(await readFile(resolve(directory, `${observation.id}-transport.json`), 'utf8'));
        assert.deepEqual(retained, observation.transport); assert.equal(order.at(-1), 'transport');
      }
      order.push('observation');
    } });
  assert.deepEqual(received, spec.cases.slice(0, 2).map(entry => entry.question));
  assert.deepEqual(capture.cases.map(entry => entry.status), ['observed', 'error', 'unexecuted']);
  assert.equal(capture.cases[0].matchesExpectedStatus, false);
  assert.equal(capture.complete, false); assert.equal(capture.stoppedBecause, 'API_MODEL_UNAVAILABLE');
  assert.equal(JSON.stringify(capture).includes('private fixture detail'), false);
  for (const entry of capture.cases) assert.equal(entry.grade, undefined);
  await assert.rejects(writeNewJson(resolve(directory, 'F02-fixture-transport.json'), { replacement: true }), { code: 'EEXIST' });
}));

test('v6 blank ledger matches fixed preparation and the CLI offers no retry, subset, provider or path controls', async () => {
  const spec = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v6.json'), 'utf8'));
  const baseline = await loadBaseline(), history = await acceptanceQuestionHistory(SET_ID, baseline);
  assert.deepEqual(validateAcceptanceSpec(spec, { setId: SET_ID, ...history,
    evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) }), { cases: 18, criteria: 54 });
  assert.equal(spec.cases.flatMap(entry => entry.required).length, 36);
  assert.equal(spec.cases.flatMap(entry => entry.forbidden).length, 18);
  const blank = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v6-review-template.json'), 'utf8'));
  assert.deepEqual(blank, createReviewTemplate(spec));
  assert.equal(blank.independentAcceptance, false); assert.equal(blank.ownerIndependenceVerification, null);
  assert.equal(blank.humanReviewerCount, 0); assert.equal(blank.realParticipantCount, 0);
  assert.equal(blank.reviewer.independenceAttestation, null);
  assert.deepEqual(parseAcceptanceArguments(['--v6', 'capture', 'fresh-candidate']), { command: 'capture', label: 'fresh-candidate', setId: SET_ID });
  for (const args of [['--v14', 'verify'], ['--v6', '--v5', 'verify'], ['--v6', 'capture', 'fresh', '--retry'],
    ['--v6', 'capture', 'fresh', '--case', 'F01'], ['--v6', 'verify', 'config/generation.openai.json'],
    ['--v6', '--provider', 'openai', 'capture', 'fresh'], ['--v6', 'capture', '../escape'], ['verify', '--v6']]) {
    assert.throws(() => parseAcceptanceArguments(args), /Use \[--v2\|--v3\|--v4\|--v5\|--v6\]/);
  }
});

test('all historical acceptance verifiers expose changed candidate bytes without refreshing any lock', async () => {
  for (const version of [1, 2, 3, 4, 5]) {
    const path = resolve(root, `evaluation/answer-acceptance-v${version}.lock.json`), before = await readFile(path);
    await assert.rejects(verifyAcceptance(`answer-acceptance-v${version}`), /Frozen identity changed/);
    assert.deepEqual(await readFile(path), before);
  }
});

test('v6 saved-context inspection rejects changed scores/targets/caps and keeps added code separate from example-request semantics', () => {
  const chunkMap = new Map([
    ['raw', { pointId: 'raw', documentId: 'document-one', evidenceId: 'RAW', headingPath: ['Resource: fixture', 'Arguments'],
      content: '* `region` - (Optional) Region for this fixture.' }],
    ['target', { pointId: 'target', documentId: 'document-one', evidenceId: 'CODE', headingPath: ['Resource: fixture', 'Example Usage'],
      content: '```hcl\nresource "fixture" "example" {}\n```' }],
  ]);
  const ranking = (pointId, score) => ({ pointId, score, evidenceId: chunkMap.get(pointId).evidenceId });
  const result = { sources: [{ pointId: 'target', score: 0.8, retrievalOrigin: 'supplement' }, { pointId: 'raw', score: 0.9, retrievalOrigin: 'raw' }],
    debug: { rankings: [ranking('raw', 0.9)], omittedPointIds: [], answerContext: {
      protocol: 'document-scoped-context-1.1.0', caps: { documents: 2, pointsPerDocument: 3, newPoints: 4 },
      requestedDocuments: [{ documentId: 'document-one', selected: true }],
      requestedAtoms: [{ documentId: 'document-one', kind: 'example', name: 'Example Usage', pointIds: ['target'], selectedPointIds: ['target'], omittedPointIds: [] }],
      targetedQueries: [{ documentId: 'document-one', pointIds: ['target'], rankings: [ranking('target', 0.8)] }],
      queries: [{ documentId: 'document-one', limit: 2, rankings: [ranking('raw', 0.7)] }],
      addedPointIds: ['target'], includedPointIds: ['target', 'raw'], budgetOmittedPointIds: [],
      omittedSupplements: [], omittedSupplementPointIds: [],
      sourceOrigins: [{ pointId: 'target', documentId: 'document-one', origin: 'supplement' }, { pointId: 'raw', documentId: 'document-one', origin: 'raw' }],
    } } };
  const inspected = inspectSavedV6Context(result, chunkMap);
  assert.ok(inspected.checks.every(check => check.passed));
  assert.deepEqual(inspected.diagnostic.exampleAdditions, ['target']);
  assert.equal(inspected.diagnostic.semanticGrade, undefined);
  const changes = [
    [value => { value.sources[1].score = 0.7; }, 'included-source-scores-retain-original-raw-or-first-supplement-scores'],
    [value => { value.debug.answerContext.targetedQueries[0].pointIds = ['unrequested']; }, 'targeted-queries-retain-exact-requested-id-sets-and-real-scores'],
    [value => { value.debug.answerContext.queries[0].limit = 3; }, 'semantic-and-targeted-query-budgets-share-three-points-per-selected-document'],
    [value => { value.debug.answerContext.requestedAtoms[0].selectedPointIds = []; }, 'requested-atom-names-and-point-identities-come-from-indexed-sources'],
    [value => { value.debug.answerContext.budgetOmittedPointIds = ['target']; }, 'whole-point-budget-omissions-and-included-source-order-are-truthful'],
  ];
  for (const [change, name] of changes) {
    const altered = structuredClone(result); change(altered);
    assert.equal(inspectSavedV6Context(altered, chunkMap).checks.find(check => check.name === name).passed, false, name);
  }
  // Similarity context can contain code without a positive example target. This
  // is reported as context data, without assigning an emitted-answer verdict.
  const noExampleRequest = structuredClone(result);
  noExampleRequest.debug.answerContext.requestedAtoms = [];
  noExampleRequest.debug.answerContext.targetedQueries = [];
  noExampleRequest.debug.answerContext.queries = [{ documentId: 'document-one', limit: 3, rankings: [ranking('target', 0.8), ranking('raw', 0.7)] }];
  const incidental = inspectSavedV6Context(noExampleRequest, chunkMap);
  assert.ok(incidental.checks.every(check => check.passed));
  assert.deepEqual(incidental.diagnostic.requestedExampleAtoms, []);
  assert.equal(incidental.diagnostic.supplementalCodePoints[0].pointId, 'target');
});
