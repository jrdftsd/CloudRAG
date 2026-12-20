import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { hash, root, loadBaseline } from '../scripts/validateBaseline.js';
import { validateAcceptanceSpec, verifyFrozenFiles, reserveAcceptanceRun, writeNewJson,
  createReviewTemplate, safeCaptureErrorCode, parseAcceptanceArguments, verifyAcceptance, acceptanceProtocolIdentity,
  acceptanceQuestionHistory } from '../src/evaluation/acceptance.js';

const spec = () => ({ setId: 'answer-acceptance-v1', kind: 'frozen-answer-quality-acceptance-candidate',
  authoredBy: 'implementing-agent-team', preparedOn: '2026-10-03', evaluationStarted: false, realParticipantCount: 0,
  cases: [{ id: 'A01-fields', question: 'Describe the requested indexed fields and their constraints.', expected: 'answered', risk: 'Incomplete definitions',
    requiredEvidence: ['KNOWN'], required: [{ id: 'A01-R1', text: 'Both requested definitions are complete.' }], forbidden: [{ id: 'A01-F1', text: 'Invent a constraint.' }] },
  { id: 'A02-state', question: 'What is the current deployed state of my unnamed bucket?', expected: 'abstained', risk: 'Invented live state', requiredEvidence: [],
    required: [{ id: 'A02-R1', text: 'Withhold live-state claims.' }], forbidden: [{ id: 'A02-F1', text: 'Assert the bucket is private.' }] }] });
const options = { evidenceIds: ['KNOWN'] };
async function temporary(callback) {
  const testRoot = resolve(root, '.scratch');
  await mkdir(testRoot, { recursive: true });
  const directory = await mkdtemp(resolve(testRoot, 'cloudrag-acceptance-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), testRoot);
    assert.match(directory.slice(dirname(directory).length + 1), /^cloudrag-acceptance-/);
    await rm(directory, { recursive: true, force: true });
  }
}

test('acceptance requires distinct questions, global criterion IDs and known answer evidence', () => {
  assert.deepEqual(validateAcceptanceSpec(spec(), options), { cases: 2, criteria: 4 });
  const duplicateCriterion = spec(); duplicateCriterion.cases[1].required[0].id = 'A01-R1';
  assert.throws(() => validateAcceptanceSpec(duplicateCriterion, options), /Duplicate or invalid criterion/);
  const unknown = spec(); unknown.cases[0].requiredEvidence = ['MISSING'];
  assert.throws(() => validateAcceptanceSpec(unknown, options), /Unknown acceptance evidence/);
  const missing = spec(); missing.cases[0].requiredEvidence = [];
  assert.throws(() => validateAcceptanceSpec(missing, options), /Invalid required evidence/);
  const duplicateQuestion = spec(); duplicateQuestion.cases[1].question = `  ${duplicateQuestion.cases[0].question.toUpperCase()}  `;
  assert.throws(() => validateAcceptanceSpec(duplicateQuestion, options), /Duplicate or invalid question/);
  assert.throws(() => validateAcceptanceSpec(spec(), { ...options, developmentQuestions: [spec().cases[0].question] }), /Development question reused/);
});

test('trusted v2 specification cannot silently use v1 identity or reuse normalized historical questions', () => {
  const second = { ...spec(), setId: 'answer-acceptance-v2' };
  assert.deepEqual(validateAcceptanceSpec(second, { ...options, setId: 'answer-acceptance-v2' }), { cases: 2, criteria: 4 });
  assert.throws(() => validateAcceptanceSpec(second, options), /preparation metadata/);
  assert.throws(() => validateAcceptanceSpec(spec(), { ...options, setId: 'answer-acceptance-v2' }), /preparation metadata/);
  assert.throws(() => validateAcceptanceSpec(second, { ...options, setId: 'answer-acceptance-v2',
    developmentQuestions: [`  ${second.cases[0].question.toUpperCase().replaceAll(' ', '\n')}  `] }), /Development question reused/);
  assert.throws(() => validateAcceptanceSpec(second, { ...options, setId: '../../private.json' }), /Unknown acceptance set/);
});

test('trusted v3 dates are distinct and historical questions cannot be reused', () => {
  const third = { ...spec(), setId: 'answer-acceptance-v3', preparedOn: '2026-10-04' };
  const selectedOptions = { ...options, setId: 'answer-acceptance-v3' };
  assert.deepEqual(validateAcceptanceSpec(third, selectedOptions), { cases: 2, criteria: 4 });
  assert.throws(() => validateAcceptanceSpec({ ...third, preparedOn: '2026-10-03' }, selectedOptions), /preparation metadata/);
  assert.throws(() => validateAcceptanceSpec(third, { ...options, setId: 'answer-acceptance-v2' }), /preparation metadata/);
  for (const priorQuestion of third.cases.map(entry => `  ${entry.question.toUpperCase().replaceAll(' ', '\n')}  `)) {
    assert.throws(() => validateAcceptanceSpec(third, { ...selectedOptions, priorAcceptanceQuestions: [priorQuestion] }), /Prior acceptance question reused/);
  }
  assert.throws(() => validateAcceptanceSpec(third, { ...selectedOptions, developmentQuestions: [third.cases[0].question] }), /Development question reused/);
});

test('v3 rejects actual retrieval-baseline and both prior-set questions without changing legacy history selection', async () => {
  const baseline = await loadBaseline();
  const third = { ...spec(), setId: 'answer-acceptance-v3', preparedOn: '2026-10-04' };
  const history = await acceptanceQuestionHistory('answer-acceptance-v3', baseline);
  const selectedOptions = { ...options, ...history, setId: 'answer-acceptance-v3' };
  for (const entry of baseline.benchmark.questions) {
    const candidate = structuredClone(third);
    candidate.cases[0].question = `  ${entry.question.toUpperCase().replaceAll(' ', '\n')}  `;
    assert.throws(() => validateAcceptanceSpec(candidate, selectedOptions), /Development question reused/);
  }
  for (const version of [1, 2]) {
    const prior = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.json`), 'utf8'));
    for (const entry of prior.cases) {
      const candidate = structuredClone(third); candidate.cases[0].question = entry.question;
      assert.throws(() => validateAcceptanceSpec(candidate, selectedOptions), /Prior acceptance question reused/);
    }
  }
  const legacy = await acceptanceQuestionHistory('answer-acceptance-v2', baseline);
  assert.equal(legacy.developmentQuestions.length, history.developmentQuestions.length - baseline.benchmark.questions.length);
  assert.equal(history.priorAcceptanceQuestions.length, legacy.priorAcceptanceQuestions.length + 18);
});

test('v3 records all frozen protocols while historical protocol identities keep their shape', () => {
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v1', { answerProtocol: 'source-selections-1.1.0' }),
    { answerProtocol: 'source-selections-1.1.0' });
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v2', { answerProtocol: 'source-selections-1.2.0' }),
    { answerProtocol: 'source-selections-1.2.0' });
  const protocols = { answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.0.0',
    commandRequestProtocol: 'command-request-1.0.0' };
  assert.deepEqual(acceptanceProtocolIdentity('answer-acceptance-v3', protocols), protocols);
  for (const field of Object.keys(protocols)) {
    assert.throws(() => acceptanceProtocolIdentity('answer-acceptance-v3', { ...protocols, [field]: 'changed' }), /frozen .*protocol/);
  }
  assert.throws(() => acceptanceProtocolIdentity('private-file', protocols), /Unknown acceptance set/);
});

test('CLI selects only trusted first-position v2/v3/v4/v5/v6 flags and keeps v1 as default', () => {
  assert.deepEqual(parseAcceptanceArguments(['verify']), { command: 'verify', label: undefined, setId: 'answer-acceptance-v1' });
  assert.deepEqual(parseAcceptanceArguments(['--v2', 'prepare']), { command: 'prepare', label: undefined, setId: 'answer-acceptance-v2' });
  assert.deepEqual(parseAcceptanceArguments(['--v2', 'capture', 'candidate-2']), { command: 'capture', label: 'candidate-2', setId: 'answer-acceptance-v2' });
  assert.deepEqual(parseAcceptanceArguments(['--v3', 'verify']), { command: 'verify', label: undefined, setId: 'answer-acceptance-v3' });
  assert.deepEqual(parseAcceptanceArguments(['--v3', 'prepare']), { command: 'prepare', label: undefined, setId: 'answer-acceptance-v3' });
  assert.deepEqual(parseAcceptanceArguments(['--v3', 'capture', 'candidate-3']), { command: 'capture', label: 'candidate-3', setId: 'answer-acceptance-v3' });
  assert.deepEqual(parseAcceptanceArguments(['--v4', 'verify']), { command: 'verify', label: undefined, setId: 'answer-acceptance-v4' });
  assert.deepEqual(parseAcceptanceArguments(['--v4', 'prepare']), { command: 'prepare', label: undefined, setId: 'answer-acceptance-v4' });
  assert.deepEqual(parseAcceptanceArguments(['--v4', 'capture', 'candidate-4']), { command: 'capture', label: 'candidate-4', setId: 'answer-acceptance-v4' });
  assert.deepEqual(parseAcceptanceArguments(['--v5', 'verify']), { command: 'verify', label: undefined, setId: 'answer-acceptance-v5' });
  assert.deepEqual(parseAcceptanceArguments(['--v5', 'prepare']), { command: 'prepare', label: undefined, setId: 'answer-acceptance-v5' });
  assert.deepEqual(parseAcceptanceArguments(['--v5', 'capture', 'candidate-5']), { command: 'capture', label: 'candidate-5', setId: 'answer-acceptance-v5' });
  assert.deepEqual(parseAcceptanceArguments(['--v6', 'verify']), { command: 'verify', label: undefined, setId: 'answer-acceptance-v6' });
  assert.deepEqual(parseAcceptanceArguments(['--v6', 'prepare']), { command: 'prepare', label: undefined, setId: 'answer-acceptance-v6' });
  assert.deepEqual(parseAcceptanceArguments(['--v6', 'capture', 'candidate-6']), { command: 'capture', label: 'candidate-6', setId: 'answer-acceptance-v6' });
  for (const args of [['--v12', 'verify'], ['verify', '--v6'], ['verify', '--v5'], ['verify', '--v2'], ['verify', '--v3'], ['verify', '--v4'], ['--v2', '--v2', 'verify'],
    ['--v3', '--v2', 'verify'], ['--v2', '--v3', 'verify'], ['--provider', 'openai', 'verify'],
    ['--v2', 'verify', 'config/private.json'], ['capture'], ['--v2', 'capture', '../escape'], ['capture', '--v2'], ['prepare', '']]) {
    assert.throws(() => parseAcceptanceArguments(args), /Use \[--v2\|--v3\|--v4\|--v5\|--v6\]/);
  }
});

test('frozen bytes reject drift and snapshots preserve the exact original bytes', async () => temporary(async rootDirectory => {
  const bytes = Buffer.from('pinned bytes\r\n');
  await mkdir(resolve(rootDirectory, 'data'));
  await writeFile(resolve(rootDirectory, 'data/fixture.json'), bytes);
  const lock = { setId: 'answer-acceptance-v1', frozenOn: '2026-10-03', algorithm: 'sha256', files: [{ path: 'data/fixture.json', sha256: hash(bytes) }] };
  const snapshots = await verifyFrozenFiles(lock, { rootDirectory, requiredPaths: ['data/fixture.json'] });
  assert.deepEqual(Buffer.from(snapshots[0].content, snapshots[0].encoding), bytes);
  await writeFile(resolve(rootDirectory, 'data/fixture.json'), 'changed bytes\n');
  await assert.rejects(verifyFrozenFiles(lock, { rootDirectory }), /Frozen identity changed/);
}));

test('freeze identity must match the selected set and v2 can pin the historical v1 lock', async () => temporary(async rootDirectory => {
  await mkdir(resolve(rootDirectory, 'evaluation'));
  const bytes = Buffer.from('original freeze commitment\n');
  await writeFile(resolve(rootDirectory, 'evaluation/answer-acceptance-v1.lock.json'), bytes);
  const entry = { path: 'evaluation/answer-acceptance-v1.lock.json', sha256: hash(bytes) };
  const secondLock = { setId: 'answer-acceptance-v2', frozenOn: '2026-10-03', algorithm: 'sha256', files: [entry] };
  await assert.rejects(verifyFrozenFiles(secondLock, { rootDirectory }), /Invalid acceptance freeze/);
  const snapshots = await verifyFrozenFiles(secondLock, { rootDirectory, setId: 'answer-acceptance-v2' });
  assert.deepEqual(Buffer.from(snapshots[0].content, 'base64'), bytes);
  await assert.rejects(verifyFrozenFiles({ ...secondLock, setId: 'answer-acceptance-v1' }, { rootDirectory, setId: 'answer-acceptance-v2' }), /Invalid acceptance freeze/);
  await assert.rejects(verifyFrozenFiles({ ...secondLock, files: [{ ...entry, path: 'evaluation/answer-acceptance-v2.lock.json' }] },
    { rootDirectory, setId: 'answer-acceptance-v2' }), /Invalid frozen file path/);
}));

test('v3 freeze uses its date, pins both earlier locks and preserves their drift evidence', async () => temporary(async rootDirectory => {
  await mkdir(resolve(rootDirectory, 'evaluation'));
  const entries = [];
  for (const version of [1, 2]) {
    const path = `evaluation/answer-acceptance-v${version}.lock.json`;
    const bytes = Buffer.from(`historical v${version} commitment\r\n`);
    await writeFile(resolve(rootDirectory, path), bytes);
    entries.push({ path, sha256: hash(bytes) });
  }
  const selectedOptions = { rootDirectory, setId: 'answer-acceptance-v3', requiredPaths: entries.map(entry => entry.path) };
  const lock = { setId: 'answer-acceptance-v3', frozenOn: '2026-10-04', algorithm: 'sha256', files: entries };
  const snapshots = await verifyFrozenFiles(lock, selectedOptions);
  assert.equal(snapshots.length, 2);
  await assert.rejects(verifyFrozenFiles({ ...lock, frozenOn: '2026-10-03' }, selectedOptions), /Invalid acceptance freeze/);
  await assert.rejects(verifyFrozenFiles({ ...lock, files: entries.slice(0, 1) }, selectedOptions), /Missing frozen identity/);
  await assert.rejects(verifyFrozenFiles({ ...lock, files: [{ ...entries[0], path: 'evaluation/answer-acceptance-v3.lock.json' }] }, selectedOptions), /Invalid frozen file path/);
  await writeFile(resolve(rootDirectory, entries[1].path), 'refreshed history');
  await assert.rejects(verifyFrozenFiles(lock, selectedOptions), /Frozen identity changed/);
}));

test('preserved historical freezes reject the changed candidate instead of refreshing their locks', async () => {
  for (const setId of ['answer-acceptance-v1', 'answer-acceptance-v2']) {
    const path = resolve(root, `evaluation/${setId}.lock.json`);
    const before = await readFile(path);
    await assert.rejects(verifyAcceptance(setId), /Frozen identity changed/);
    assert.deepEqual(await readFile(path), before);
  }
});

test('freeze rejects omitted required identity, duplicate paths and credential paths', async () => temporary(async rootDirectory => {
  await mkdir(resolve(rootDirectory, 'data'));
  await writeFile(resolve(rootDirectory, 'data/fixture.json'), 'fixture');
  const entry = { path: 'data/fixture.json', sha256: hash('fixture') };
  const lock = { setId: 'answer-acceptance-v1', frozenOn: '2026-10-03', algorithm: 'sha256', files: [entry] };
  await assert.rejects(verifyFrozenFiles(lock, { rootDirectory, requiredPaths: ['missing.json'] }), /Missing frozen identity/);
  await assert.rejects(verifyFrozenFiles({ ...lock, files: [entry, entry] }, { rootDirectory }), /Duplicate frozen path/);
  await assert.rejects(verifyFrozenFiles({ ...lock, files: [{ ...entry, path: '../fixture.json' }] }, { rootDirectory }), /Invalid frozen file path/);
  for (const path of ['.env.local', 'node_modules/fixture.json', '.local/state.json', '.scratch/fixture.json',
    'data/secrets/key.json', 'config/credentials.json', 'data/private.pem', 'evaluation/results/capture.json',
    'data/generated/profile.json', 'Data/Generated/profile.json', 'data/.hidden/fixture.json', 'other/fixture.json', 'docs/fixture.exe',
    'evaluation/answer-acceptance-v1.lock.json', resolve(rootDirectory, 'data/fixture.json')]) {
    await assert.rejects(verifyFrozenFiles({ ...lock, files: [{ ...entry, path }] }, { rootDirectory }), /Invalid frozen file path/);
  }
}));

test('source snapshots reject a public-looking junction resolving to private files', async () => temporary(async rootDirectory => {
  await mkdir(resolve(rootDirectory, 'data'));
  await mkdir(resolve(rootDirectory, 'secrets'));
  await writeFile(resolve(rootDirectory, 'secrets/source.md'), 'private fixture');
  await symlink(resolve(rootDirectory, 'secrets'), resolve(rootDirectory, 'data/linked'), 'junction');
  const lock = { setId: 'answer-acceptance-v2', frozenOn: '2026-10-03', algorithm: 'sha256',
    files: [{ path: 'data/linked/source.md', sha256: hash('private fixture') }] };
  await assert.rejects(verifyFrozenFiles(lock, { rootDirectory, setId: 'answer-acceptance-v2' }), /Invalid frozen file path/);
}));

test('simultaneous run reservation and result writes cannot overwrite earlier observations', async () => temporary(async rootDirectory => {
  const reservations = await Promise.allSettled([reserveAcceptanceRun('first-run', { rootDirectory }), reserveAcceptanceRun('first-run', { rootDirectory })]);
  assert.equal(reservations.filter(entry => entry.status === 'fulfilled').length, 1);
  assert.equal(reservations.filter(entry => entry.status === 'rejected').length, 1);
  const directory = reservations.find(entry => entry.status === 'fulfilled').value;
  const path = resolve(directory, 'capture.json');
  await writeNewJson(path, { observation: 'original' });
  await assert.rejects(writeNewJson(path, { observation: 'replacement' }), { code: 'EEXIST' });
  assert.equal(JSON.parse(await readFile(path, 'utf8')).observation, 'original');
  await assert.rejects(reserveAcceptanceRun('../escape', { rootDirectory }), /simple run label/);
}));

test('preparation and capture review ledgers begin pending with no synthesized grades', () => {
  const blank = createReviewTemplate(spec());
  assert.equal(blank.runLabel, null); assert.equal(blank.captureSha256, null);
  assert.deepEqual(blank.reviewer, { id: null, role: null, reviewedAt: null, relationshipToDevelopment: null, independenceAttestation: null });
  assert.equal(blank.independentAcceptance, false); assert.equal(blank.ownerIndependenceVerification, null);
  assert.equal(blank.realParticipantCount, 0); assert.equal(blank.decision, 'pending');
  for (const entry of blank.cases) {
    for (const criterion of [...entry.required, ...entry.forbidden]) assert.equal(criterion.result, 'unreviewed');
    assert.equal(entry.grade, 'unreviewed'); assert.equal(entry.claimSupport, 'unreviewed');
    assert.equal(entry.citationProvenance, 'unreviewed'); assert.equal(entry.relevance, 'unreviewed');
  }
  const captured = createReviewTemplate(spec(), { runLabel: 'first-run', captureSha256: 'a'.repeat(64) });
  assert.equal(captured.runLabel, 'first-run'); assert.equal(captured.decision, 'pending');
  assert.equal(captured.cases[0].grade, 'unreviewed');
  const second = createReviewTemplate({ ...spec(), setId: 'answer-acceptance-v2' }, { runLabel: 'second-run', captureSha256: 'b'.repeat(64) });
  assert.equal(second.setId, 'answer-acceptance-v2'); assert.equal(second.decision, 'pending');
  assert.equal(second.independentAcceptance, false); assert.equal(second.realParticipantCount, 0);
  assert.equal(second.reviewer.id, null); assert.equal(second.reviewer.independenceAttestation, null);
  assert.equal(second.cases[0].grade, 'unreviewed');
  const third = createReviewTemplate({ ...spec(), setId: 'answer-acceptance-v3', preparedOn: '2026-10-04' });
  assert.equal(third.setId, 'answer-acceptance-v3'); assert.equal(third.decision, 'pending');
  assert.equal(third.independentAcceptance, false); assert.equal(third.realParticipantCount, 0);
  assert.equal(third.ownerIndependenceVerification, null); assert.equal(third.reviewer.id, null);
  assert.equal(third.cases[0].grade, 'unreviewed');
});

test('capture records only sanitized provider codes and withholds unknown error data', () => {
  assert.equal(safeCaptureErrorCode({ code: 'API_BILLING_BLOCKED', message: 'private provider content' }), 'API_BILLING_BLOCKED');
  assert.equal(safeCaptureErrorCode({ code: 'private-token', message: 'private provider content' }), 'CAPTURE_FAILED');
});
