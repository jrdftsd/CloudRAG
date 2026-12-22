import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadBaseline, loadValidators } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, validateAcceptanceSpec,
  verifyFrozenFiles, verifyAcceptance, createReviewTemplate, captureAcceptanceSequence,
  parseAcceptanceArguments, writeNewJson } from '../src/evaluation/acceptance.js';
import { V7_BASE_COMMIT, V7_PREPARED_ON, V7_PROTOCOLS, V7_PREPARATION_PATHS, V7_PREFLIGHT_PATH, V7_CAPTURE_RESERVATION,
  v7RequiredPaths, v7CommittedPaths, v7CommittedFiles, collectQuestionStrings, assertV7BasePreserved,
  validateV7Preflight, reserveV7Capture } from '../src/evaluation/acceptanceV7.js';
import { inspectV7SavedObservation, summarizeV7Diagnostics } from '../src/evaluation/acceptanceV7Audit.js';
import { passageChoices, selectionPlan, expandDraft } from '../src/generation/compact.js';
import { validateGrounding } from '../src/generation/grounding.js';
import { createApp } from '../src/server/app.js';

// Synthetic workflow fixtures only. Never import/read Agent A's new questions or
// call the candidate's request gates, readiness, retrieval or model for them.
const SET_ID = 'answer-acceptance-v7';
const fixture = () => ({ setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
  preparedOn: V7_PREPARED_ON, evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
  cases: Array.from({ length: 18 }, (_, index) => ({ id: `G${String(index + 1).padStart(2, '0')}-fixture`,
    question: `Offline workflow fixture ${index + 1}; no services or gold.`, expected: index < 12 ? 'answered' : 'abstained',
    risk: 'Synthetic workflow assertion.', requiredEvidence: index < 12 ? ['FIXTURE'] : [],
    required: [1, 2].map(number => ({ id: `G${index + 1}-R${number}`, text: 'Synthetic explicit requirement.' })),
    forbidden: [{ id: `G${index + 1}-F1`, text: 'Synthetic forbidden criterion.' }] })) });
const options = { setId: SET_ID, evidenceIds: ['FIXTURE'] };
const lock = files => ({ setId: SET_ID, frozenOn: V7_PREPARED_ON, algorithm: 'sha256', files });
const routes = () => ({ intendedObservationCases: ['G13-fixture'], pairedDocumentationCases: ['G01-fixture'],
  providerCoverageCases: ['G14-fixture'], positiveExampleCases: ['G02-fixture'], noPositiveExampleCases: ['G03-fixture'] });
async function temporary(callback) {
  const parent = resolve(root, '.scratch'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-acceptance-v7-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent); assert.match(directory.slice(parent.length + 1), /^cloudrag-acceptance-v7-/);
    await rm(directory, { recursive: true, force: true });
  }
}

test('v7 binds the published shared correction, changed selection/command/observation and unchanged context', () => {
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, V7_PROTOCOLS), V7_PROTOCOLS);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen .*protocol/, 'Historical v7 must reject current candidate drift');
  for (const field of Object.keys(V7_PROTOCOLS)) assert.throws(() => acceptanceProtocolIdentity(SET_ID,
    { ...V7_PROTOCOLS, [field]: 'drift' }), /frozen .*protocol/);
  assert.deepEqual(validateAcceptanceSpec(fixture(), options), { cases: 18, criteria: 54 });
  for (const changed of [{ preparedOn: '2026-10-08' }, { humanReviewerCount: 1 }, { realParticipantCount: 1 }, { evaluationStarted: true }]) {
    assert.throws(() => validateAcceptanceSpec({ ...fixture(), ...changed }, options), /preparation metadata/);
  }
  const missing = fixture(); delete missing.humanReviewerCount;
  assert.throws(() => validateAcceptanceSpec(missing, options), /preparation metadata/);
  const changed = fixture(); changed.cases[0].expected = 'abstained';
  assert.throws(() => validateAcceptanceSpec(changed, options), /18 tasks/);
  changed.cases[0].expected = 'answered'; changed.cases[0].required.pop();
  assert.throws(() => validateAcceptanceSpec(changed, options), /36 required/);
});

test('v7 history rejects every prior acceptance and development/benchmark/synthetic string without new question probes', async () => {
  const history = await acceptanceQuestionHistory(SET_ID, await loadBaseline());
  assert.equal(history.priorAcceptanceQuestions.length, 108);
  for (const [questions, pattern] of [[history.priorAcceptanceQuestions, /Prior acceptance question reused/],
    [history.developmentQuestions, /Development question reused/]]) {
    for (const question of questions) {
      const spec = fixture(); spec.cases[0].question = ` \n${question.toUpperCase().replace(/\s+/g, '\n\t')} `;
      assert.throws(() => validateAcceptanceSpec(spec, { ...options, ...history }), pattern);
    }
  }
  assert.deepEqual(collectQuestionStrings({ cases: [{ question: 'Fixture question', result: { question: 'Nested original question' } }],
    ignored: 'Other text', nested: { question: { type: 'string' } } }), ['Fixture question', 'Nested original question']);
});

test('v7 inventory comes from all public completed-candidate files and preserves every historical report/attempt', async () => {
  const base = v7CommittedPaths(); assert.equal(base.length, 351);
  const paths = v7RequiredPaths(); assert.deepEqual(paths, await acceptanceRequiredPaths(SET_ID));
  assert.deepEqual(paths, [...new Set(paths)].sort());
  for (const path of ['backend/src/generation/exampleCoverage.js', 'backend/src/generation/proseCoverage.js',
    'config/generation.local.json', 'config/generation.openai.json', 'config/tokenizer.generation.json',
    'backend/tests/v6Corrections.test.js', 'backend/scripts/startQdrant.ps1',
    'data/tokenizers/qwen2.5-coder-7b-instruct/LICENSE', ...V7_PREPARATION_PATHS, V7_PREFLIGHT_PATH,
    'docs/v6-correction-stopped-readiness-2026-10-09-1.json', 'docs/v6-correction-incomplete-selection-2026-10-09-4.json',
    'docs/v6-correction-stopped-generation-transport-2026-10-09-5.json',
    'docs/v6-correction-stopped-generation-transport-2026-10-09-6.json',
    'docs/answer-acceptance-v6-review-disagreements-2026-10-09-1.json',
    'docs/answer-acceptance-v6-relevance-adjudication-2026-10-09-1.json']) assert.ok(paths.includes(path), path);
  for (const path of base.filter(path => /^(?:docs|evaluation|frontend|config|data)\//.test(path))) assert.ok(paths.includes(path), path);
  for (const path of ['README.md', 'AGENTS.md', '.env.example', '.gitignore', 'backend/src/retrieval/.gitkeep',
    'evaluation/answer-acceptance-v7.lock.json']) assert.ok(!paths.includes(path), path);
  for (const path of paths) assert.doesNotMatch(path, /(?:^|\/)(?:results|generated|dist|node_modules|\.env[^/]*)(?:\/|$)/);
  assert.equal(paths.filter(path => path.startsWith('frontend/')).length, 11);
  const blobs = v7CommittedFiles(V7_BASE_COMMIT, ['frontend/src/review.css', 'package.json']);
  for (const [path, bytes] of blobs) {
    assert.ok(bytes.includes(Buffer.from('\r\n'))); assert.ok(bytes.includes(Buffer.from('\n')));
    if (path.startsWith('frontend/')) assert.equal(hash(bytes), hash(await readFile(resolve(root, path))));
  }
});

test('v7 protected bytes cannot drift, normalize, disappear or acquire a new runtime helper', () => {
  const base = new Map(['backend/src/generation/service.js', 'config/generation.openai.json', 'frontend/src/review.css',
    'data/source.md', 'docs/original-failure.json', 'evaluation/answer-acceptance-v6.lock.json', '.gitattributes']
    .map(path => [path, Buffer.from('literal\r\nthen LF\n')]));
  const candidate = new Map(base); candidate.set('docs/new-preparation.json', Buffer.from('new')); assertV7BasePreserved(base, candidate);
  for (const path of base.keys()) {
    const changed = new Map(candidate); changed.set(path, Buffer.from('literal\nthen LF\n'));
    assert.throws(() => assertV7BasePreserved(base, changed), /Corrected base drift/);
    changed.delete(path); assert.throws(() => assertV7BasePreserved(base, changed), /Corrected base drift/);
  }
  candidate.set('backend/src/generation/new-rule.js', Buffer.from('new'));
  assert.throws(() => assertV7BasePreserved(base, candidate), /Unexpected runtime addition/);
  candidate.delete('backend/src/generation/new-rule.js');
  const manifest = '{"scripts":{"acceptance:verify":"node backend/scripts/answerAcceptance.js --v6 verify","acceptance:prepare":"node backend/scripts/answerAcceptance.js --v6 prepare","start":"trusted startup"}}\r\n';
  base.set('package.json', Buffer.from(manifest));
  const expected = manifest.replace('--v6 verify', '--v7 verify').replace('--v6 prepare', '--v7 prepare');
  candidate.set('package.json', Buffer.from(expected)); assertV7BasePreserved(base, candidate);
  candidate.set('package.json', Buffer.from(expected.replace('trusted startup', 'untrusted profile')));
  assert.throws(() => assertV7BasePreserved(base, candidate), /two trusted V7 aliases/);
  candidate.set('package.json', Buffer.from(expected.replace('\r\n', '\n')));
  assert.throws(() => assertV7BasePreserved(base, candidate), /Unexpected package bytes/);
});

test('v7 freeze path checks retain mixed bytes and reject private roots, alternate extensions, symlink escapes and own lock', async () => temporary(async rootDirectory => {
  const bytes = Buffer.from('fixture\r\nthen LF\n'); const files = [];
  for (const path of ['frontend/.gitattributes', '.gitattributes', 'frontend/src/style.css',
    'backend/scripts/startQdrant.ps1', 'data/tokenizers/qwen2.5-coder-7b-instruct/LICENSE', 'config/generation.local.json']) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
    files.push({ path, sha256: hash(bytes) });
  }
  const snapshots = await verifyFrozenFiles(lock(files), { rootDirectory, setId: SET_ID, requiredPaths: files.map(entry => entry.path) });
  assert.ok(snapshots.every(entry => Buffer.from(entry.content, 'base64').equals(bytes)));
  await assert.rejects(verifyFrozenFiles(lock(files.slice(1)), { rootDirectory, setId: SET_ID, requiredPaths: ['frontend/.gitattributes'] }), /Missing frozen identity/);
  for (const path of ['frontend/.env.local', 'data/generated/profile.json', 'frontend/dist/index.html', 'backend/private.pem',
    'backend/credentials.json', 'frontend/../config/profile.json', 'evaluation/answer-acceptance-v7.lock.json', 'data/arbitrary/LICENSE']) {
    await assert.rejects(verifyFrozenFiles(lock([{ path, sha256: hash(bytes) }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  }
  await mkdir(resolve(rootDirectory, 'secrets')); await writeFile(resolve(rootDirectory, 'secrets/fixture.js'), bytes);
  await symlink(resolve(rootDirectory, 'secrets'), resolve(rootDirectory, 'frontend/linked'), 'junction');
  await assert.rejects(verifyFrozenFiles(lock([{ path: 'frontend/linked/fixture.js', sha256: hash(bytes) }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  await writeFile(resolve(rootDirectory, files[0].path), bytes.toString().replaceAll('\r\n', '\n'));
  await assert.rejects(verifyFrozenFiles(lock(files), { rootDirectory, setId: SET_ID }), /Frozen identity changed/);
}));

test('v7 requires a separate complete source preflight bound to all four Agent A files before freeze', () => {
  const spec = fixture(), preparationFiles = V7_PREPARATION_PATHS.map(path => ({ path, sha256: 'a'.repeat(64) }));
  const preflight = { kind: 'offline-v7-source-preflight', candidateBaseCommit: V7_BASE_COMMIT, agentAPreparationCommit: 'b'.repeat(40),
    approvedForFreeze: true, candidateQuestionsProbed: false, blankMetadataVerified: true, protocols: V7_PROTOCOLS, preparationFiles,
    humanReviewerCount: 0, realParticipantCount: 0, independentAcceptance: false, routingDiagnostics: routes(),
    caseChecks: spec.cases.map(entry => ({ id: entry.id, answerabilityVerified: true, criteriaVerified: true, noveltyVerified: true,
      completeAtomsVerified: true, boundsVerified: true })) };
  validateV7Preflight(preflight, spec, preparationFiles);
  for (const mutate of [value => { value.approvedForFreeze = false; }, value => { value.candidateQuestionsProbed = true; },
    value => { value.caseChecks[0].completeAtomsVerified = false; }, value => { value.preparationFiles[0].sha256 = 'c'.repeat(64); },
    value => { value.protocols.answerProtocol = 'source-selections-1.2.0'; }, value => { value.humanReviewerCount = 1; },
    value => { value.caseChecks.reverse(); }, value => { value.agentAPreparationCommit = null; }]) {
    const changed = structuredClone(preflight); mutate(changed);
    assert.throws(() => validateV7Preflight(changed, spec, preparationFiles), /separate complete source preflight/);
  }
  const changed = structuredClone(preflight); changed.routingDiagnostics.intendedObservationCases = ['G01-fixture'];
  assert.throws(() => validateV7Preflight(changed, spec, preparationFiles), /routing diagnostics/);
});

test('v7 permits one capture reservation across labels and preserves stopped reservations without retry', async () => temporary(async rootDirectory => {
  const identity = { setId: SET_ID, freezeSha256: 'a'.repeat(64) };
  await assert.rejects(reserveV7Capture(identity, '../escape', { rootDirectory }), /Invalid V7 capture/);
  await reserveV7Capture(identity, 'fixture-original', { rootDirectory });
  const before = await readFile(resolve(rootDirectory, V7_CAPTURE_RESERVATION));
  await assert.rejects(reserveV7Capture(identity, 'fixture-alternate-label', { rootDirectory }), /no retry or alternate run label/);
  assert.deepEqual(await readFile(resolve(rootDirectory, V7_CAPTURE_RESERVATION)), before);
  assert.equal(JSON.parse(before).retryPermitted, false);
}));

test('v7 capture saves transport first, retains wrong status and stops exactly once with all later tasks unexecuted', async () => temporary(async directory => {
  const spec = fixture(), received = [], order = [];
  const transport = { async request(question, _validators, { onTransport }) {
    assert.equal(typeof question, 'string'); received.push(question);
    const retained = { route: '/api/chat', httpStatus: 200, contentType: 'text/event-stream', rawBody: 'fixture raw SSE', elapsedMs: 2 };
    await onTransport(retained); order.push('transport');
    if (received.length === 2) throw Object.assign(new Error('private fixture error'), { code: 'OUTPUT_LIMIT', transport: retained });
    return { result: { status: 'abstained', blocks: [], sources: [], elapsedMs: 1 }, transport: retained, events: [] };
  } };
  const capture = await captureAcceptanceSequence(spec, { transport, onTransport: (id, value) => writeNewJson(resolve(directory, `${id}-transport.json`), value),
    onObservation: async observation => {
      if (observation.status !== 'unexecuted') assert.deepEqual(JSON.parse(await readFile(resolve(directory, `${observation.id}-transport.json`))), observation.transport);
      order.push('observation');
    } });
  assert.deepEqual(received, spec.cases.slice(0, 2).map(entry => entry.question));
  assert.deepEqual(order.slice(0, 4), ['transport', 'observation', 'transport', 'observation']);
  assert.deepEqual(capture.cases.map(entry => entry.status), ['observed', 'error', ...Array(16).fill('unexecuted')]);
  assert.equal(capture.cases[0].matchesExpectedStatus, false); assert.equal(capture.complete, false); assert.equal(capture.stoppedBecause, 'OUTPUT_LIMIT');
  assert.equal(JSON.stringify(capture).includes('private fixture error'), false); assert.ok(capture.cases.every(entry => entry.grade === undefined));
}));

async function selectorFixture(status = 'answered') {
  const validators = await loadValidators();
  const question = 'S3 fixture: explain fields: field_1, field_2, field_3, field_4, field_5, field_6.';
  const chunk = { pointId: 'fixture-point', documentId: 'fixture-document', evidenceId: 'FIXTURE', sourceType: 'terraform',
    headingPath: ['Resource: fixture', 'Argument Reference'],
    content: Array.from({ length: 6 }, (_, index) => `* \`field_${index + 1}\` - (Optional) Complete synthetic definition ${index + 1}.`).join('\n') };
  const sources = [{ ...chunk, sourceId: 'C1', score: 0.9, retrievalOrigin: 'raw' }], plan = selectionPlan(sources, question);
  const selection = { status }, result = validateGrounding(expandDraft(selection, sources, question), sources, validators.GeneratedAnswer);
  const context = { protocol: 'document-scoped-context-1.1.0', caps: { documents: 2, pointsPerDocument: 3, newPoints: 4 },
    requestedDocuments: [], requestedAtoms: [], targetedQueries: [], queries: [], addedPointIds: [], includedPointIds: [chunk.pointId],
    budgetOmittedPointIds: [], omittedSupplements: [], omittedSupplementPointIds: [],
    sourceOrigins: [{ pointId: chunk.pointId, documentId: chunk.documentId, origin: 'raw' }] };
  const identity = { ...V7_PROTOCOLS, datasetId: 'fixture-dataset', embeddingConfigId: 'fixture-embedding', topK: 5, contextTokens: 32768, maxOutputTokens: 800 };
  Object.assign(result, { sources, elapsedMs: 10, cache: { hit: false },
    usage: { provider: 'openai', inputTokens: 111, outputTokens: 8, cachedInputTokens: 0, durationMs: 1 },
    debug: { ...identity, inputTokens: 111, estimatedInputTokenUpperBound: 150,
      rankings: [{ pointId: chunk.pointId, evidenceId: chunk.evidenceId, score: 0.9 }], omittedPointIds: [], answerContext: context,
      serverIncludedPassageIds: plan.required.map(choice => choice.selectionId), unresolvedPassageRequests: [], selectionOmittedPassageIds: [] } });
  return { entry: { id: 'fixture-reserved', question, expected: status }, observation: { result, selection, serverElapsedMs: 10,
    transport: { elapsedMs: 12 }, matchesExpectedStatus: true }, options: { identity, chunkMap: new Map([[chunk.pointId, chunk]]), validateAnswer: validators.GeneratedAnswer } };
}

test('v7 saved replay validates status-only wire against the saved question and preserves model abstention', async () => {
  for (const status of ['answered', 'abstained']) {
    const { entry, observation, options } = await selectorFixture(status);
    const inspected = inspectV7SavedObservation(entry, observation, options);
    assert.ok(inspected.checks.every(check => check.passed), JSON.stringify(inspected.checks.filter(check => !check.passed)));
    assert.equal(inspected.diagnostic.statusOnlyWire, true); assert.equal(inspected.diagnostic.reservedPassageCount, 6);
    assert.equal(inspected.diagnostic.semanticGrade, 'unreviewed'); assert.equal(observation.result.blocks.length, status === 'answered' ? 6 : 0);
    observation.selection.selections = [];
    assert.equal(inspectV7SavedObservation(entry, observation, options).checks.find(check => check.name.endsWith('saved-selector-wire-is-strict-and-question-bound')).passed, false);
  }
});

test('v7 saved replay detects source/score/coverage/usage/timing mutations without assigning source quality', async () => {
  const { entry, observation, options } = await selectorFixture();
  for (const [mutate, suffix] of [[value => { value.result.sources[0].content += '\nwrong'; }, 'actual-source-payloads-match-pinned-points'],
    [value => { value.result.sources[0].score = 0.3; }, 'included-source-scores-retain-original-raw-or-first-supplement-scores'],
    [value => { value.result.debug.serverIncludedPassageIds.pop(); }, 'reserved-excluded-and-unresolved-atoms-match-saved-diagnostics'],
    [value => { value.result.usage.inputTokens = 40000; }, 'authoritative-hosted-usage-and-fresh-application-cache'],
    [value => { value.result.usage.cachedInputTokens = 112; }, 'authoritative-hosted-usage-and-fresh-application-cache'],
    [value => { value.result.elapsedMs = 20; }, 'full-validated-service-timing']]) {
    const changed = structuredClone(observation); mutate(changed);
    assert.equal(inspectV7SavedObservation(entry, changed, options).checks.find(check => check.name.endsWith(suffix)).passed, false, suffix);
  }
});

test('v7 diagnostics keep routing, status, unavailable cases, API caching and ten-second timing separate from semantics', () => {
  const cases = [{ id: 'G13-fixture', observationPolicyValid: false, expectedStatusAgreement: true },
    { id: 'G01-fixture', modelGenerated: true, ordinarySelectionObserved: true, statusOnlyWire: true, expectedStatusAgreement: false,
      serviceElapsedMs: 10001, apiCachedInputTokens: 42, usage: { inputTokens: 100, outputTokens: 4 } },
    { id: 'G14-fixture', unexecuted: true }, { id: 'G02-fixture', error: 'OUTPUT_LIMIT' }];
  const audit = summarizeV7Diagnostics(cases, routes(), ['6.66.0']);
  assert.deepEqual(audit.policyPathAudit.missingCases, ['G13-fixture']); assert.deepEqual(audit.providerCoveragePathAudit.unavailableCases, ['G14-fixture']);
  assert.equal(audit.metrics.apiCachedInputTokens, 42); assert.equal(audit.metrics.applicationCacheHits, 0);
  assert.deepEqual(audit.metrics.modelRequestsOverTenSeconds, ['G01-fixture']);
  assert.equal(audit.semanticAcceptanceClaimed, undefined); assert.equal(audit.metrics.fullPasses, undefined);
});

test('v7 workflow controls and gold cannot enter the question-only HTTP contract', async () => {
  const received = [];
  const service = { async answer(question, { emit }) {
    received.push(question);
    await emit('done', { status: 'abstained', reason: 'Synthetic fixture.', blocks: [], sources: [], elapsedMs: 1, answer: 'Synthetic fixture.' });
  } };
  const server = await new Promise(resolveServer => {
    const listener = createApp(service).listen(0, '127.0.0.1', () => resolveServer(listener));
  });
  const url = `http://127.0.0.1:${server.address().port}/api/chat`;
  try {
    for (const field of ['setId', 'provider', 'generationConfigPath', 'profile', 'filePath', 'gold', 'criteria', 'retrievalRuntime', 'testRuntime', 'history']) {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'A synthetic HTTP boundary fixture.', [field]: 'untrusted control' }) });
      assert.equal(response.status, 400, field); await response.text();
    }
    assert.deepEqual(received, []);
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'A synthetic HTTP boundary fixture.' }) });
    assert.equal(response.status, 200); assert.match(await response.text(), /event: done/);
    assert.deepEqual(received, ['A synthetic HTTP boundary fixture.']);
  } finally {
    await new Promise(resolveClosed => { server.close(resolveClosed); server.closeAllConnections(); });
  }
});

test('v7 CLI/aliases keep v1 default and offer no provider/path/runtime/subset/retry/gold controls; ledger remains blank', async () => {
  assert.equal(parseAcceptanceArguments(['verify']).setId, 'answer-acceptance-v1');
  for (const command of ['verify', 'prepare', 'capture']) assert.equal(parseAcceptanceArguments(['--v7', command,
    ...(command === 'capture' ? ['fixture-original'] : [])]).setId, SET_ID);
  for (const args of [['--v13', 'verify'], ['--v7', '--v6', 'verify'], ['--v7', 'capture', 'fixture', '--retry'],
    ['--v7', 'capture', 'fixture', '--case', 'G01'], ['--v7', 'verify', 'config/generation.openai.json'],
    ['--v7', '--provider', 'openai', 'capture', 'fixture'], ['--v7', 'capture', '../escape'], ['--v7', 'capture', 'fixture', '--gold'],
    ['--v7', 'capture', 'fixture', '--test-runtime']]) assert.throws(() => parseAcceptanceArguments(args), /or --v7/);
  const blank = createReviewTemplate(fixture());
  assert.equal(blank.humanReviewerCount, 0); assert.equal(blank.realParticipantCount, 0); assert.equal(blank.independentAcceptance, false);
  assert.equal(blank.ownerIndependenceVerification, null); assert.ok(Object.values(blank.reviewer).every(value => value === null));
  assert.ok(blank.cases.every(entry => entry.grade === 'unreviewed' && [...entry.required, ...entry.forbidden].every(item => item.result === 'unreviewed')));
  const scripts = JSON.parse(await readFile(resolve(root, 'package.json'))).scripts;
  assert.equal(scripts['acceptance:verify'], 'node backend/scripts/answerAcceptance.js --v12 verify');
  assert.equal(scripts['acceptance:prepare'], 'node backend/scripts/answerAcceptance.js --v12 prepare');
  for (const version of [1, 2, 3, 4, 5, 6]) {
    const path = resolve(root, `evaluation/answer-acceptance-v${version}.lock.json`), before = await readFile(path);
    await assert.rejects(verifyAcceptance(`answer-acceptance-v${version}`), /Frozen identity changed/);
    assert.deepEqual(await readFile(path), before);
  }
});
