import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, validateAcceptanceSpec,
  verifyFrozenFiles, verifyAcceptance, createReviewTemplate, captureAcceptanceSequence, parseAcceptanceArguments,
  writeNewJson } from '../src/evaluation/acceptance.js';
import { V9_BASE_COMMIT, V9_PREPARED_ON, V9_PROTOCOLS, V9_PREPARATION_PATHS, V9_PREFLIGHT_PATH,
  V9_CAPTURE_RESERVATION, v9Git, v9CommittedPaths, v9CommittedFiles, v9RequiredPaths,
  validateV9Preflight, assertV9BasePreserved, v9ExpectedHistoricalTest, reserveV9Capture,
  reserveV9Freeze, v9CommonReservationPath, verifyV9CaptureReservation, verifyV9Preparation } from '../src/evaluation/acceptanceV9.js';
import { V9_OFFLINE_VERIFICATION_PATH, validateV9OfflineVerification } from '../src/evaluation/acceptanceV9.js';
import { summarizeV9Diagnostics } from '../src/evaluation/acceptanceV9Audit.js';

// Synthetic safeguards only: never read or run a V9 candidate question, source
// selector/policy probe, readiness check, retrieval request or provider call.
const SET_ID = 'answer-acceptance-v9';
const fixture = () => ({ setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
  preparedOn: V9_PREPARED_ON, evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
  cases: Array.from({ length: 18 }, (_, index) => ({ id: `I${String(index + 1).padStart(2, '0')}-fixture`,
    question: `Offline synthetic workflow fixture ${index + 1}.`, expected: index < 12 ? 'answered' : 'abstained',
    risk: 'Synthetic workflow assertion.', requiredEvidence: index < 12 ? ['FIXTURE'] : [],
    required: [1, 2].map(number => ({ id: `I${index + 1}-R${number}`, text: 'Synthetic explicit requirement.' })),
    forbidden: [{ id: `I${index + 1}-F1`, text: 'Synthetic forbidden criterion.' }] })) });
const options = { setId: SET_ID, evidenceIds: ['FIXTURE'] };
const routes = () => ({ intendedObservationCases: ['I13-fixture'], pairedDocumentationCases: ['I01-fixture'],
  providerCoverageCases: ['I14-fixture'], positiveExampleCases: ['I02-fixture'], noPositiveExampleCases: ['I03-fixture'] });
const evidence = () => [{ evidenceId: 'FIXTURE', documentContentHash: 'c'.repeat(64), sectionSha256: 'd'.repeat(64) }];
const preparationFiles = () => V9_PREPARATION_PATHS.map(path => ({ path, sha256: 'a'.repeat(64) }));
function preflight(spec = fixture()) {
  return { kind: 'offline-v9-source-preflight', preparedOn: V9_PREPARED_ON, candidateBaseCommit: V9_BASE_COMMIT,
    preparationCommit: 'b'.repeat(40), approvedForFreeze: true, candidateQuestionsProbed: false, candidateResponsesInspected: false,
    blankMetadataVerified: true, protocols: V9_PROTOCOLS, preparationFiles: preparationFiles(), sourceEvidence: evidence(),
    humanReviewerCount: 0, realParticipantCount: 0, independentAcceptance: false, independenceAttestation: null,
    ownerIndependenceVerification: null, reviewer: { id: 'fixture-source-preflight', role: 'implementing-team-source-preflight',
      freshSession: true, authoredQuestions: false, authoredRuntime: false, performedCapture: false, inspectedCandidateResponses: false },
    routingDiagnostics: routes(), caseChecks: spec.cases.map(entry => ({ id: entry.id, answerabilityVerified: true,
      criteriaVerified: true, noveltyVerified: true, completeAtomsVerified: true, ownershipVerified: true, boundsVerified: true,
      criterionChecks: [...entry.required, ...entry.forbidden].map(item => ({ id: item.id, verified: true, basis: 'Synthetic explicit source/unsupported basis.' })) })) };
}
async function temporary(callback) {
  const parent = resolve(root, '.scratch'); await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-acceptance-v9-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent); assert.match(directory.slice(parent.length + 1), /^cloudrag-acceptance-v9-/);
    await rm(directory, { recursive: true, force: true });
  }
}
async function fixtureRepository(parent) {
  const directory = resolve(parent, 'primary'); await mkdir(directory);
  v9Git(['init', '--quiet'], directory);
  v9Git(['config', 'core.autocrlf', 'false'], directory); v9Git(['config', 'core.eol', 'lf'], directory);
  v9Git(['config', 'user.name', 'Workflow Fixture'], directory);
  v9Git(['config', 'user.email', 'fixture@example.invalid'], directory);
  await writeFile(resolve(directory, 'fixture.txt'), 'Synthetic fixture only.\n');
  v9Git(['add', 'fixture.txt'], directory); v9Git(['commit', '--quiet', '-m', 'Synthetic fixture'], directory);
  const worktree = resolve(parent, 'linked'); v9Git(['worktree', 'add', '--quiet', '--detach', worktree], directory);
  return { directory, worktree };
}

test('v9 binds unchanged corrected protocols and fixed composition while every historical default still rejects drift', () => {
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, V9_PROTOCOLS), V9_PROTOCOLS);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen .*protocol/);
  for (const key of Object.keys(V9_PROTOCOLS)) assert.throws(() => acceptanceProtocolIdentity(SET_ID,
    { ...V9_PROTOCOLS, [key]: 'drift' }), /frozen .*protocol/);
  assert.deepEqual(validateAcceptanceSpec(fixture(), options), { cases: 18, criteria: 54 });
  for (const change of [{ preparedOn: '2026-10-10' }, { humanReviewerCount: 1 }, { realParticipantCount: 1 }, { evaluationStarted: true }]) {
    assert.throws(() => validateAcceptanceSpec({ ...fixture(), ...change }, options), /preparation metadata/);
  }
  const changed = fixture(); changed.cases[0].expected = 'abstained';
  assert.throws(() => validateAcceptanceSpec(changed, options), /18 tasks/);
  changed.cases[0].expected = 'answered'; changed.cases[0].required.pop();
  assert.throws(() => validateAcceptanceSpec(changed, options), /36 required/);
  for (let version = 1; version < 9; version++) assert.throws(() => acceptanceProtocolIdentity(`answer-acceptance-v${version}`), /frozen .*protocol/);
});

test('v9 machine-only history rejects all prior questions including development records without answer feedback or candidate probes', async () => {
  const history = await acceptanceQuestionHistory(SET_ID, await loadBaseline());
  assert.equal(history.priorAcceptanceQuestions.length, 144);
  for (const [questions, pattern] of [[history.priorAcceptanceQuestions, /Prior acceptance question reused/],
    [history.developmentQuestions, /Development question reused/]]) {
    for (const question of questions) {
      const spec = fixture(); spec.cases[0].question = ` \n${question.toUpperCase().replace(/\s+/g, '\n\t')} `;
      assert.throws(() => validateAcceptanceSpec(spec, { ...options, ...history }), pattern);
    }
  }
});

test('v9 inventory derives from exact published base including pinned runtime, all histories, frontend and new preparation/workflow', async () => {
  const paths = v9RequiredPaths(); assert.deepEqual(paths, await acceptanceRequiredPaths(SET_ID));
  assert.deepEqual(paths, [...new Set(paths)].sort());
  for (const path of v9CommittedPaths().filter(path => /^(?:docs|evaluation|frontend|config|data)\//.test(path))) assert.ok(paths.includes(path), path);
  for (const path of [...V9_PREPARATION_PATHS, V9_PREFLIGHT_PATH, 'backend/src/generation/fieldCatalogCoverage.js',
    'backend/src/generation/observationRequest.js', 'backend/src/evaluation/acceptanceV7.js',
    'evaluation/answer-acceptance-v7.lock.json', 'docs/v7-correction-development-capture-2026-10-11-1.json',
    'docs/v7-correction-development-capture-2026-10-11-2.json', 'config/generation.local.json',
    'data/tokenizers/qwen2.5-coder-7b-instruct/LICENSE', 'backend/scripts/startQdrant.ps1']) assert.ok(paths.includes(path), path);
  for (const path of ['README.md', 'AGENTS.md', '.env.local', '.gitignore', 'backend/src/retrieval/.gitkeep',
    'evaluation/answer-acceptance-v9.lock.json']) assert.ok(!paths.includes(path), path);
  const [bytes] = v9CommittedFiles(V9_BASE_COMMIT, ['frontend/src/review.css']).values();
  assert.equal(hash(bytes), hash(await readFile(resolve(root, 'frontend/src/review.css'))));
  assert.ok(bytes.includes(Buffer.from('\r\n')));
});

test('v9 preserves all existing bytes except documented CLI/package/test expectations and rejects broad evaluation or runtime drift', () => {
  const manifest = '{"scripts":{"acceptance:verify":"node backend/scripts/answerAcceptance.js --v8 verify","acceptance:prepare":"node backend/scripts/answerAcceptance.js --v8 prepare","start":"trusted startup"}}\r\n';
  const base = new Map([['package.json', Buffer.from(manifest)], ...['backend/src/generation/service.js',
    'backend/src/evaluation/acceptanceV7.js', 'backend/scripts/freezeAnswerAcceptanceV7.js', 'backend/tests/generation.test.js',
    'config/generation.openai.json', 'frontend/src/review.css', 'data/source.md', 'docs/original-failure.json',
    'evaluation/answer-acceptance-v7.lock.json', '.gitattributes'].map(path => [path, Buffer.from('original\r\nLF\n')])]);
  const candidate = new Map(base); candidate.set('package.json', Buffer.from(manifest.replace('--v8 verify', '--v9 verify').replace('--v8 prepare', '--v9 prepare')));
  assertV9BasePreserved(base, candidate);
  for (const path of base.keys()) {
    const before = candidate.get(path); candidate.set(path, Buffer.from('changed\n'));
    assert.throws(() => assertV9BasePreserved(base, candidate), /Corrected base drift/); candidate.set(path, before);
    candidate.delete(path); assert.throws(() => assertV9BasePreserved(base, candidate), /Corrected base drift/); candidate.set(path, before);
  }
  for (const path of ['backend/src/generation/new-rule.js', 'backend/src/evaluation/new-history-editor.js', 'frontend/new.js']) {
    candidate.set(path, Buffer.from('new')); assert.throws(() => assertV9BasePreserved(base, candidate), /Unexpected non-evaluation addition/); candidate.delete(path);
  }
  for (const path of ['backend/tests/acceptance.test.js', 'backend/tests/acceptanceV6.test.js', 'backend/tests/acceptanceV7.test.js']) {
    const original = Buffer.from("Fixture ['--v9', 'verify']\r\nHistorical frozen rejection remains.\n");
    base.set(path, original); candidate.set(path, v9ExpectedHistoricalTest(path, original)); assertV9BasePreserved(base, candidate);
    candidate.set(path, Buffer.from('Historical test deleted')); assert.throws(() => assertV9BasePreserved(base, candidate), /Corrected base drift/);
    candidate.set(path, v9ExpectedHistoricalTest(path, original));
  }
});

test('v9 exact evaluation module exception rejects arbitrary historical-verifier edits', async () => {
  const path = 'backend/src/evaluation/acceptance.js';
  const base = v9CommittedFiles(V9_BASE_COMMIT, [path]);
  const currentBytes = await readFile(resolve(root, path));
  const frozen = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v9.lock.json')));
  const bytes = v9CommittedFiles(frozen.candidateCommit, [path]).get(path), candidate = new Map([[path, bytes]]);
  assert.throws(() => assertV9BasePreserved(base, new Map([[path, currentBytes]])), /only the reviewed V9 allowlist delta/);
  assertV9BasePreserved(base, candidate);
  candidate.set(path, Buffer.concat([bytes, Buffer.from('\n// Unreviewed historical verifier edit.\n')]));
  assert.throws(() => assertV9BasePreserved(base, candidate), /only the reviewed V9 allowlist delta/);
  candidate.delete(path); assert.throws(() => assertV9BasePreserved(base, candidate), /only the reviewed V9 allowlist delta/);
});

test('v9 source preflight requires fresh reviewer, explicit criterion basis, section hashes and no candidate probes', () => {
  const spec = fixture(), record = preflight(spec);
  validateV9Preflight(record, spec, preparationFiles(), evidence());
  for (const mutate of [value => { value.approvedForFreeze = false; }, value => { value.candidateQuestionsProbed = true; },
    value => { value.candidateResponsesInspected = true; }, value => { value.reviewer.authoredQuestions = true; },
    value => { value.reviewer.freshSession = false; }, value => { value.reviewer.authoredRuntime = true; },
    value => { value.ownerIndependenceVerification = true; }, value => { value.caseChecks[0].criterionChecks.pop(); },
    value => { value.caseChecks[0].criterionChecks[0].basis = ''; }, value => { value.caseChecks[0].ownershipVerified = false; },
    value => { value.preparationFiles[0].sha256 = 'e'.repeat(64); }, value => { value.caseChecks.reverse(); },
    value => { value.preparationCommit = null; }, value => { value.protocols = { ...V9_PROTOCOLS, observationRequestProtocol: 'drift' }; }]) {
    const changed = structuredClone(record); mutate(changed);
    assert.throws(() => validateV9Preflight(changed, spec, preparationFiles(), evidence()), /fresh separate complete source preflight/);
  }
  for (const mutate of [value => { value.sourceEvidence = []; }, value => { value.sourceEvidence[0].sectionSha256 = 'f'.repeat(64); }]) {
    const changed = structuredClone(record); mutate(changed);
    assert.throws(() => validateV9Preflight(changed, spec, preparationFiles(), evidence()), /pinned source identities/);
  }
  const changed = structuredClone(record); changed.routingDiagnostics.intendedObservationCases = ['I01-fixture'];
  assert.throws(() => validateV9Preflight(changed, spec, preparationFiles(), evidence()), /routing diagnostics/);
});

test('v9 requires a separate completed offline receipt and rejects skipped checks, missing byte evidence or incomplete inventory', () => {
  const requiredPaths = ['backend/src/evaluation/acceptanceV9.js', V9_PREFLIGHT_PATH, V9_OFFLINE_VERIFICATION_PATH];
  const context = { preparationCommit: 'a'.repeat(40), sourcePreflightSha256: 'b'.repeat(64), requiredPaths };
  const receipt = { kind: 'offline-v9-verification', candidateBaseCommit: V9_BASE_COMMIT,
    preparationCommit: context.preparationCommit, sourcePreflightSha256: context.sourcePreflightSha256,
    checkedCommit: 'c'.repeat(40), allRequiredOfflineChecksPassed: true,
    checks: ['npm run validate', 'npm test', 'npm run build'].map(command => ({ command, passed: true })),
    literalVerification: { stagedBlobsVerified: true, cleanCheckoutVerified: true },
    files: requiredPaths.filter(path => path !== V9_OFFLINE_VERIFICATION_PATH).map(path => ({ path, sha256: 'd'.repeat(64) })) };
  validateV9OfflineVerification(receipt, context);
  for (const mutate of [value => { value.checks[1].passed = false; }, value => { value.checks.pop(); },
    value => { value.allRequiredOfflineChecksPassed = false; }, value => { value.literalVerification.stagedBlobsVerified = false; },
    value => { value.literalVerification.cleanCheckoutVerified = false; }, value => { value.checkedCommit = null; },
    value => { value.sourcePreflightSha256 = 'e'.repeat(64); }, value => { value.files.pop(); },
    value => { value.files.push(value.files[0]); }, value => { value.files[0].sha256 = 'invalid'; }]) {
    const changed = structuredClone(receipt); mutate(changed);
    assert.throws(() => validateV9OfflineVerification(changed, context), /completed offline/);
  }
});

test('v9 capture reservation is create-only across labels and linked checkouts even if local reservation is removed', async () => temporary(async parent => {
  const { directory, worktree } = await fixtureRepository(parent), identity = { setId: SET_ID, freezeSha256: 'a'.repeat(64) };
  await assert.rejects(reserveV9Capture(identity, '../escape', { rootDirectory: directory }), /Invalid V9 capture/);
  await reserveV9Capture(identity, 'fixture-original', { rootDirectory: directory });
  const path = v9CommonReservationPath('capture', directory), before = await readFile(path);
  assert.equal(v9CommonReservationPath('capture', worktree), path);
  await verifyV9CaptureReservation(JSON.parse(before), { rootDirectory: directory });
  await assert.rejects(reserveV9Capture(identity, 'fixture-alternate', { rootDirectory: directory }), /preserve it without retry/);
  await rm(resolve(directory, V9_CAPTURE_RESERVATION));
  await assert.rejects(reserveV9Capture(identity, 'fixture-other-checkout', { rootDirectory: worktree }), /shared Git metadata.*no retry/);
  assert.deepEqual(await readFile(path), before);
  const changed = JSON.parse(before); changed.runLabel = 'altered';
  await assert.rejects(verifyV9CaptureReservation(changed, { rootDirectory: directory }), /reservation drift/);
}));

test('v9 shared freeze reservation blocks a second freeze from any linked checkout without touching original bytes', async () => temporary(async parent => {
  const { directory, worktree } = await fixtureRepository(parent), identity = { setId: SET_ID, candidateCommit: 'a'.repeat(40) };
  await reserveV9Freeze(identity, { rootDirectory: directory });
  const path = v9CommonReservationPath('freeze', directory), before = await readFile(path);
  await assert.rejects(reserveV9Freeze({ ...identity, candidateCommit: 'b'.repeat(40) }, { rootDirectory: worktree }), /shared Git metadata.*no retry/);
  assert.deepEqual(await readFile(path), before); assert.equal(JSON.parse(before).retryPermitted, false);
}));

test('v9 preparation must be a published candidate ancestor, not a separate unmerged author commit', async () => temporary(async parent => {
  const directory = resolve(parent, 'single-branch-clone');
  const sourceBranch = v9Git(['for-each-ref', '--contains', V9_BASE_COMMIT,
    '--format=%(refname:short)', 'refs/heads'], root).toString().trim().split('\n')[0];
  assert.ok(sourceBranch, 'The source checkout must retain a branch containing the published base.');
  v9Git(['clone', '--quiet', '--no-checkout', '--single-branch', '--branch', sourceBranch, resolve(root).replaceAll('\\', '/'), directory]);
  v9Git(['config', 'core.autocrlf', 'false'], directory); v9Git(['config', 'core.eol', 'lf'], directory);
  v9Git(['config', 'user.name', 'Workflow Fixture'], directory); v9Git(['config', 'user.email', 'fixture@example.invalid'], directory);
  v9Git(['checkout', '--quiet', '--detach', V9_BASE_COMMIT], directory);
  for (const path of V9_PREPARATION_PATHS) { await mkdir(dirname(resolve(directory, path)), { recursive: true }); await writeFile(resolve(directory, path), 'Synthetic preparation identity fixture.\n'); }
  v9Git(['add', '--', ...V9_PREPARATION_PATHS], directory); v9Git(['commit', '--quiet', '-m', 'Synthetic preparation'], directory);
  const preparationCommit = v9Git(['rev-parse', 'HEAD'], directory).toString().trim();
  verifyV9Preparation(preparationCommit, preparationCommit, directory);
  v9Git(['checkout', '--quiet', '--detach', V9_BASE_COMMIT], directory);
  await writeFile(resolve(directory, 'README.md'), 'Synthetic separate branch fixture.\n');
  v9Git(['add', 'README.md'], directory); v9Git(['commit', '--quiet', '-m', 'Synthetic unrelated candidate'], directory);
  const otherCommit = v9Git(['rev-parse', 'HEAD'], directory).toString().trim();
  assert.throws(() => verifyV9Preparation(preparationCommit, otherCommit, directory));
}));

test('v9 frozen path validation retains literal mixed bytes and rejects omitted, private, traversal and own-lock paths', async () => temporary(async rootDirectory => {
  const bytes = Buffer.from('fixture\r\nthen LF\n'), files = [];
  for (const path of ['frontend/.gitattributes', '.gitattributes', 'frontend/src/style.css',
    'backend/scripts/startQdrant.ps1', 'data/tokenizers/qwen2.5-coder-7b-instruct/LICENSE', 'config/generation.local.json']) {
    await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
    files.push({ path, sha256: hash(bytes) });
  }
  const lock = files => ({ setId: SET_ID, frozenOn: V9_PREPARED_ON, algorithm: 'sha256', files });
  const snapshots = await verifyFrozenFiles(lock(files), { rootDirectory, setId: SET_ID, requiredPaths: files.map(entry => entry.path) });
  assert.ok(snapshots.every(entry => Buffer.from(entry.content, 'base64').equals(bytes)));
  await assert.rejects(verifyFrozenFiles(lock(files.slice(1)), { rootDirectory, setId: SET_ID, requiredPaths: ['frontend/.gitattributes'] }), /Missing frozen identity/);
  for (const path of ['frontend/.env.local', 'data/generated/profile.json', 'frontend/dist/index.html', 'backend/private.pem',
    'backend/credentials.json', 'frontend/../config/profile.json', 'evaluation/answer-acceptance-v9.lock.json', 'data/arbitrary/LICENSE']) {
    await assert.rejects(verifyFrozenFiles(lock([{ path, sha256: hash(bytes) }]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
  }
  await writeFile(resolve(rootDirectory, files[0].path), bytes.toString().replaceAll('\r\n', '\n'));
  await assert.rejects(verifyFrozenFiles(lock(files), { rootDirectory, setId: SET_ID }), /Frozen identity changed/);
}));

test('v9 one-pass sequence saves transport before decoding errors and retains all subsequent unexecuted cases', async () => temporary(async directory => {
  const spec = fixture(), received = [], order = [];
  const transport = { async request(question, _validators, { onTransport }) {
    received.push(question); const saved = { httpStatus: 200, contentType: 'text/event-stream', rawBody: 'fixture', elapsedMs: 2 };
    await onTransport(saved); order.push('transport');
    if (received.length === 2) throw Object.assign(new Error('private fixture detail'), { code: 'OUTPUT_LIMIT', transport: saved });
    return { result: { status: 'abstained', blocks: [], sources: [], elapsedMs: 1 }, transport: saved, events: [] };
  } };
  const capture = await captureAcceptanceSequence(spec, { transport,
    onTransport: (id, value) => writeNewJson(resolve(directory, `${id}-transport.json`), value),
    onObservation: async observation => {
      if (observation.status !== 'unexecuted') assert.deepEqual(JSON.parse(await readFile(resolve(directory, `${observation.id}-transport.json`))), observation.transport);
      order.push('observation');
    } });
  assert.deepEqual(received, spec.cases.slice(0, 2).map(entry => entry.question));
  assert.deepEqual(order.slice(0, 4), ['transport', 'observation', 'transport', 'observation']);
  assert.deepEqual(capture.cases.map(entry => entry.status), ['observed', 'error', ...Array(16).fill('unexecuted')]);
  assert.equal(capture.cases[0].matchesExpectedStatus, false); assert.equal(capture.complete, false);
  assert.equal(capture.stoppedBecause, 'OUTPUT_LIMIT'); assert.equal(JSON.stringify(capture).includes('private fixture detail'), false);
}));

test('v9 routing/timing diagnostics keep correct late abstention, unavailable cases and service targets distinct from semantic quality', () => {
  const cases = [{ id: 'I13-fixture', observationPolicyValid: false, expectedStatusAgreement: true },
    { id: 'I01-fixture', modelGenerated: true, ordinarySelectionObserved: true, expectedStatusAgreement: false,
      serviceElapsedMs: 10001, apiCachedInputTokens: 42, usage: { inputTokens: 100, outputTokens: 4 } },
    { id: 'I14-fixture', unexecuted: true }, { id: 'I02-fixture', error: 'OUTPUT_LIMIT' }];
  const audit = summarizeV9Diagnostics(cases, routes(), ['6.66.0']);
  assert.deepEqual(audit.policyPathAudit.missingCases, ['I13-fixture']);
  assert.deepEqual(audit.providerCoveragePathAudit.unavailableCases, ['I14-fixture']);
  assert.deepEqual(audit.metrics.modelRequestsOverTenSeconds, ['I01-fixture']);
  assert.equal(audit.metrics.fullPasses, undefined); assert.equal(audit.semanticAcceptanceClaimed, undefined);
});

test('v9 trusted CLI preserves v1 default, forbids retries/subsets/provider/path/gold, and keeps every historical lock literal', async () => {
  assert.equal(parseAcceptanceArguments(['verify']).setId, 'answer-acceptance-v1');
  for (const command of ['verify', 'prepare', 'capture']) assert.equal(parseAcceptanceArguments(['--v9', command,
    ...(command === 'capture' ? ['fixture-original'] : [])]).setId, SET_ID);
  for (const args of [['--v14', 'verify'], ['--v9', '--v7', 'verify'], ['--v9', 'capture', 'fixture', '--retry'],
    ['--v9', 'capture', 'fixture', '--case', 'I01'], ['--v9', 'verify', 'config/generation.openai.json'],
    ['--v9', '--provider', 'openai', 'capture', 'fixture'], ['--v9', 'capture', '../escape'],
    ['--v9', 'capture', 'fixture', '--gold'], ['--v9', 'capture', 'fixture', '--test-runtime']]) {
    assert.throws(() => parseAcceptanceArguments(args), /or --v9/);
  }
  const blank = createReviewTemplate(fixture());
  assert.equal(blank.ownerIndependenceVerification, null); assert.ok(Object.values(blank.reviewer).every(value => value === null));
  assert.ok(blank.cases.every(entry => entry.grade === 'unreviewed' && [...entry.required, ...entry.forbidden].every(item => item.result === 'unreviewed')));
  const scripts = JSON.parse(await readFile(resolve(root, 'package.json'))).scripts;
  assert.equal(scripts['acceptance:verify'], 'node backend/scripts/answerAcceptance.js --v13 verify');
  assert.equal(scripts['acceptance:prepare'], 'node backend/scripts/answerAcceptance.js --v13 prepare');
  for (let version = 1; version < 9; version++) {
    const path = resolve(root, `evaluation/answer-acceptance-v${version}.lock.json`), before = await readFile(path);
    await assert.rejects(verifyAcceptance(`answer-acceptance-v${version}`), /Frozen identity changed/);
    assert.deepEqual(await readFile(path), before);
  }
});
