import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, createReviewTemplate,
  parseAcceptanceArguments, validateAcceptanceSpec, verifyFrozenFiles } from '../src/evaluation/acceptance.js';
import { V12_BASE_COMMIT, V12_PREPARED_ON, V12_PROTOCOLS, V12_CAPTURE_RESERVATION, V12_PREPARATION_PATHS,
  v12AppDrift, v12RequiredPaths, v12ReservationPath, reserveV12Freeze, reserveV12Capture,
  verifyV12CaptureReservation, validateV12SourceCheck, validateV12Receipt } from '../src/evaluation/acceptanceV12.js';
import { V11_PROTOCOLS } from '../src/evaluation/acceptanceV11.js';
import { inspectV12SavedObservation } from '../src/evaluation/acceptanceV12Audit.js';
import { boundContextCheck } from '../src/evaluation/acceptanceV10Audit.js';
import { gradeV10 } from '../src/evaluation/acceptanceV10Grades.js';
import { v7Git } from '../src/evaluation/acceptanceV7.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';

const SET_ID = 'answer-acceptance-v12';
function fixture() {
  const make = (id, group, expected) => ({ id, group, question: `Fixture question ${id}?`, expected, risk: 'fixture',
    requiredEvidence: expected === 'answered' ? ['S3_BUCKET_EXAMPLE'] : [],
    required: [{ id: `${id}-R1`, text: 'Fixture fact.' }], forbidden: [{ id: `${id}-F1`, text: 'Fixture error.' }] });
  const number = value => String(value).padStart(2, '0');
  return { setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
    preparedOn: V12_PREPARED_ON, evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
    limitations: 'fixture', cases: [
      ...Array.from({ length: 18 }, (_, index) => make(`P${number(index + 1)}`, 'everyday', index < 13 ? 'answered' : 'abstained')),
      ...Array.from({ length: 6 }, (_, index) => make(`Q${number(index + 1)}`, 'hard', index < 4 ? 'answered' : 'abstained'))] };
}
const options = { setId: SET_ID, evidenceIds: ['S3_BUCKET_EXAMPLE'] };
async function temporary(run) {
  const directory = await mkdtemp(resolve(tmpdir(), 'cloudrag-v12-'));
  try { return await run(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}
async function fixtureRepository(parent) {
  const directory = resolve(parent, 'repository'), worktree = resolve(parent, 'worktree');
  await mkdir(directory);
  v7Git(['init', '--quiet'], directory);
  v7Git(['config', 'user.name', 'Fixture'], directory); v7Git(['config', 'user.email', 'fixture@example.invalid'], directory);
  await writeFile(resolve(directory, 'file.txt'), 'fixture\n');
  v7Git(['add', '.'], directory); v7Git(['commit', '--quiet', '-m', 'fixture'], directory);
  v7Git(['worktree', 'add', '--quiet', '--detach', worktree], directory);
  return { directory, worktree };
}
const captureOf = spec => ({ cases: spec.cases.map(entry => ({ id: entry.id, status: 'observed' })) });
function ledger(spec, reviewerId) {
  const value = createReviewTemplate(spec, { runLabel: 'fixture', captureSha256: 'a'.repeat(64) });
  value.reviewer.id = reviewerId;
  for (const entry of value.cases) {
    entry.required.forEach(item => { item.result = 'met'; }); entry.forbidden.forEach(item => { item.result = 'absent'; });
    entry.claimSupport = 'supported'; entry.grade = 'full_pass';
  }
  return value;
}
const grade = (change = () => {}, capture = captureOf) => {
  const spec = fixture(), a = ledger(spec, 'a'), b = ledger(spec, 'b');
  change(a, b, spec);
  return gradeV10({ spec, capture: capture(spec), captureSha256: 'a'.repeat(64), ledgers: [a, b] });
};

test('v12 stays bound to the rules it measured, rejects the changed app, and keeps two fixed question groups', () => {
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, { ...V12_PROTOCOLS }), { ...V12_PROTOCOLS });
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V12_PROTOCOLS, observationRequestProtocol: 'drift' }), /frozen .*protocol/);
  assert.equal(V12_PROTOCOLS.scopeRequestProtocol, 'scope-request-1.3.0');
  assert.equal(V12_PROTOCOLS.subjectRequestProtocol, 'subject-request-1.0.0');
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V12_PROTOCOLS, scopeRequestProtocol: 'scope-request-1.4.0' }), /frozen scope-request protocol/);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V12_PROTOCOLS, subjectRequestProtocol: 'subject-request-1.1.0' }), /frozen subject-request protocol/);
  assert.equal(Object.hasOwn(acceptanceProtocolIdentity('answer-acceptance-v11', { ...V11_PROTOCOLS }), 'subjectRequestProtocol'), false);
  assert.deepEqual(validateAcceptanceSpec(fixture(), options), { cases: 24, criteria: 48 });
  for (const change of [spec => { spec.cases.pop(); }, spec => { spec.cases[0].group = 'hard'; },
    spec => { spec.cases[0].expected = 'abstained'; }, spec => { spec.cases.reverse(); }, spec => { spec.cases[3].forbidden = []; }]) {
    const spec = fixture(); change(spec);
    assert.throws(() => validateAcceptanceSpec(spec, options), /V12 requires/);
  }
});

test('v12 refuses any question already used in an earlier set', async () => {
  const history = await acceptanceQuestionHistory(SET_ID, await loadBaseline());
  assert.equal(history.priorAcceptanceQuestions.length, 210);
  for (const question of [history.priorAcceptanceQuestions.at(-1), history.developmentQuestions[0]]) {
    const spec = fixture(); spec.cases[0].question = `  ${question.toUpperCase()} `;
    assert.throws(() => validateAcceptanceSpec(spec, { ...options, ...history }), /reused/);
  }
});

test('v12 accepts evaluation work but refuses any app, settings, source or old-result change', () => {
  const base = { 'package.json': 'answerAcceptance.js --v11 verify answerAcceptance.js --v11 prepare start', 'README.md': 'old\n' };
  const next = { 'package.json': 'answerAcceptance.js --v12 verify answerAcceptance.js --v12 prepare start', 'README.md': 'old\nnew\n' };
  const check = (changes, after = next) => v12AppDrift(changes, path => Buffer.from(base[path]), path => Buffer.from(after[path]));
  assert.deepEqual(check([['A', 'docs/new.json'], ['A', 'evaluation/answer-acceptance-v12.json'], ['M', 'package.json'],
    ['M', 'README.md'], ['M', 'backend/src/evaluation/acceptance.js'], ['A', 'backend/src/evaluation/acceptanceV12.js']]), []);
  for (const [status, path] of [['M', 'backend/src/generation/service.js'], ['A', 'backend/src/generation/new.js'],
    ['M', 'config/generation.openai.json'], ['M', 'data/aws/Versioning.md'], ['M', 'frontend/src/main.jsx'], ['M', 'compose.db.yaml'],
    ['M', 'evaluation/answer-acceptance-v11.lock.json'], ['D', 'docs/old.json'], ['M', 'backend/src/evaluation/acceptanceV11.js']]) {
    assert.deepEqual(check([[status, path]]), [path]);
  }
  assert.deepEqual(check([['M', 'package.json']], { 'package.json': `${next['package.json']} extra` }), ['package.json']);
  assert.deepEqual(check([['M', 'README.md']], { 'README.md': 'rewritten\n' }), ['README.md']);
});

test('v12 locks the app, settings, sources, old evaluations and the database image', async () => {
  const paths = v12RequiredPaths();
  assert.deepEqual(paths, await acceptanceRequiredPaths(SET_ID));
  for (const path of [...V12_PREPARATION_PATHS, 'compose.db.yaml', 'package-lock.json', 'backend/src/generation/scopeRequest.js', 'backend/src/generation/subjectRequest.js',
    'frontend/src/reviewClarity.css', 'data/aws/Versioning.md', 'evaluation/answer-acceptance-v11.lock.json']) assert.ok(paths.includes(path), path);
  for (const path of ['README.md', 'AGENTS.md', '.env.example', 'evaluation/answer-acceptance-v12.lock.json']) assert.ok(!paths.includes(path), path);
  for (const path of paths) {
    const lock = { setId: SET_ID, frozenOn: V12_PREPARED_ON, algorithm: 'sha256', files: [{ path, sha256: '0'.repeat(64) }] };
    await assert.rejects(verifyFrozenFiles(lock, { setId: SET_ID }), error => !/Invalid frozen file path/.test(error.message), path);
  }
  await temporary(async rootDirectory => {
    const bytes = Buffer.from('one\r\ntwo\n');
    const lock = paths => ({ setId: SET_ID, frozenOn: V12_PREPARED_ON, algorithm: 'sha256', files: paths.map(path => ({ path, sha256: hash(bytes) })) });
    for (const path of ['compose.db.yaml', 'frontend/.gitattributes']) {
      await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
      assert.equal((await verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID })).length, 1);
    }
    for (const path of ['.env.local', 'compose.yaml', 'data/generated/x.json', 'evaluation/answer-acceptance-v12.lock.json']) {
      await assert.rejects(verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
    }
    await writeFile(resolve(rootDirectory, 'compose.db.yaml'), 'one\ntwo\n');
    await assert.rejects(verifyFrozenFiles(lock(['compose.db.yaml']), { rootDirectory, setId: SET_ID }), /Frozen identity changed/);
  });
});

test('v12 needs a complete source check by someone who did not write the questions', () => {
  const spec = fixture();
  const record = { kind: 'v12-source-check', preparedOn: V12_PREPARED_ON, preparationCommit: 'b'.repeat(40), questionsSentToApp: false,
    reviewer: { id: 'checker', separateFromAuthor: true, authoredQuestions: false }, humanReviewerCount: 0,
    cases: spec.cases.map(entry => ({ id: entry.id, verdict: 'confirmed',
      criteria: [...entry.required, ...entry.forbidden].map(item => ({ id: item.id, verified: true, basis: 'quoted source' })) })) };
  validateV12SourceCheck(record, spec);
  for (const change of [value => { value.cases.pop(); }, value => { value.cases[0].verdict = 'problem'; },
    value => { value.cases[0].criteria[0].basis = ''; }, value => { value.cases[0].criteria.pop(); },
    value => { value.reviewer.authoredQuestions = true; }, value => { value.reviewer.separateFromAuthor = false; }, value => { value.questionsSentToApp = true; }]) {
    const changed = structuredClone(record); change(changed);
    assert.throws(() => validateV12SourceCheck(changed, spec), /source check/);
  }
});

test('v12 needs every offline check to pass here and in a fresh clone', () => {
  const checks = ['npm run validate', 'npm test', 'npm run build'].flatMap(command =>
    ['project folder', 'fresh clone'].map(where => ({ command, where, passed: true })));
  const receipt = { kind: 'v12-offline-checks', checkedCommit: 'c'.repeat(40), checks, freshCloneBytesMatch: true };
  validateV12Receipt(receipt);
  for (const change of [value => { value.checks.pop(); }, value => { value.checks[1].passed = false; },
    value => { value.freshCloneBytesMatch = false; }, value => { value.checkedCommit = null; }]) {
    const changed = structuredClone(receipt); change(changed);
    assert.throws(() => validateV12Receipt(changed), /offline checks/);
  }
});

test('v12 can be locked once and run once, even from another checkout', async () => temporary(async parent => {
  const { directory, worktree } = await fixtureRepository(parent);
  await reserveV12Freeze({ setId: SET_ID, candidateCommit: 'a'.repeat(40) }, directory);
  await assert.rejects(reserveV12Freeze({ setId: SET_ID, candidateCommit: 'b'.repeat(40) }, worktree), /already reserved/);
  const identity = { setId: SET_ID, freezeSha256: 'a'.repeat(64) };
  await assert.rejects(reserveV12Capture(identity, '../escape', directory), /Invalid V12 capture/);
  await reserveV12Capture(identity, 'first', directory);
  const path = v12ReservationPath('capture', directory), before = await readFile(path);
  assert.equal(v12ReservationPath('capture', worktree), path);
  await verifyV12CaptureReservation(JSON.parse(before), directory);
  await rm(resolve(directory, V12_CAPTURE_RESERVATION));
  await assert.rejects(reserveV12Capture(identity, 'second', directory), /already reserved/);
  await assert.rejects(reserveV12Capture(identity, 'third', worktree), /already reserved/);
  assert.deepEqual(await readFile(path), before);
}));

test('v12 context check follows the locked rule version instead of the older helper value', () => {
  const name = 'P01:saved-context-shape-and-frozen-caps', protocol = 'document-scoped-context-1.3.0';
  const context = Object.fromEntries(['requestedDocuments', 'requestedAtoms', 'targetedQueries', 'queries', 'sourceOrigins', 'addedPointIds',
    'includedPointIds', 'budgetOmittedPointIds', 'omittedSupplements', 'omittedSupplementPointIds'].map(key => [key, []]));
  const good = { ...context, protocol, caps: { documents: 2, pointsPerDocument: 3, newPoints: 4 } };
  const other = { name: 'P01:other', passed: false };
  assert.deepEqual(boundContextCheck([{ name, passed: false }, other], good, protocol), [{ name, passed: true }, other]);
  for (const bad of [{ ...good, protocol: 'document-scoped-context-1.1.0' }, { ...good, caps: { ...good.caps, newPoints: 5 } }, { ...good, queries: null }]) {
    assert.equal(boundContextCheck([{ name, passed: true }], bad, protocol)[0].passed, false);
  }
});

test('v12 audit replays every answer and refusal the current app has already saved', async () => {
  const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunkMap = new Map();
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    for (const chunk of chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens })) chunkMap.set(chunk.pointId, chunk);
  }
  const saved = (await Promise.all(['first-check-second-look', 'v11-wrong-answers'].map(async name =>
    JSON.parse(await readFile(resolve(root, `docs/${name}-development-run-2026-12-23.json`))).cases))).flat();
  const audit = (entry, change = () => {}) => {
    const result = structuredClone(entry.result); change(result);
    const { datasetId, embeddingConfigId, topK } = entry.result.debug ?? {};
    const inspected = inspectV12SavedObservation(entry, { result, serverElapsedMs: result.elapsedMs, transport: { elapsedMs: result.elapsedMs + 1 },
      matchesExpectedStatus: result.status === entry.expected }, { identity: { ...V12_PROTOCOLS, datasetId, embeddingConfigId, topK }, chunkMap });
    // These older runs didn't save the model's raw choice, so answers fail only that one check.
    return { failed: inspected.checks.filter(check => !check.passed && !(result.usage && check.name.endsWith(':gate-has-no-model-selection-or-usage'))).map(check => check.name),
      declinedBy: inspected.diagnostic.declinedBy };
  };
  // L17 was saved by source-selections-1.7.0. Later rules never offer force_destroy for
  // unfinished uploads, so its saved list of omitted passages differs, and only that.
  const changed = ['L17:reserved-excluded-and-unresolved-atoms-match-saved-diagnostics'];
  for (const entry of saved) if (!entry.result.usage) assert.deepEqual(audit(entry).failed, entry.id === 'L17' ? changed : [], entry.id);
  for (const entry of saved) if (entry.result.usage) assert.deepEqual(audit(entry).failed, [], entry.id);
  const find = id => saved.find(entry => entry.id === id);
  assert.equal(audit(find('L17')).declinedBy, 'subject-request');
  assert.equal(audit(find('L15')).declinedBy, 'required-source');
  assert.equal(audit(find('L14')).declinedBy, 'first-check');
  assert.equal(audit(find('L01')).declinedBy, null);
  // A refusal after the second look saves nothing but the first check's reason.
  const refused = { ...find('L14'), question: 'what happens to the old file when i overwrite it' };
  assert.equal(audit(refused, result => { result.reason = 'Please ask about the indexed S3 bucket, versioning, lifecycle, encryption, or public-access documentation.'; }).declinedBy, 'second-look');
  assert.deepEqual(audit(find('L17'), result => { result.debug.subjectRequestProtocol = 'subject-request-0.9.0'; }).failed.filter(name => !changed.includes(name)), ['L17:subject-rule-version-matches-lock']);
  assert.deepEqual(audit(find('L17'), result => { result.reason = 'Something else.'; }).failed.filter(name => !changed.includes(name)), ['L17:pre-model-refusal-reason-replays-exactly']);
  assert.deepEqual(audit(find('L14'), result => { result.reason = 'Something else.'; }).failed, ['L14:pre-model-refusal-reason-replays-exactly']);
});

test('v12 pass mark needs 16 everyday passes and no bad statement in either group', () => {
  assert.deepEqual(grade().result, { everyday: { passed: 18, total: 18 }, hard: { passed: 6, total: 6 },
    badStatementCases: [], passMarkMet: true });
  const fail = (ledgerValue, index) => { ledgerValue.cases[index].required[0].result = 'unmet'; ledgerValue.cases[index].grade = 'partial'; };
  assert.equal(grade((a, b) => [0, 1].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, true);
  assert.equal(grade((a, b) => [0, 1, 2].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, false);
  const hardOnly = grade((a, b) => [18, 19, 20].forEach(index => { fail(a, index); fail(b, index); })).result;
  assert.deepEqual([hardOnly.hard.passed, hardOnly.passMarkMet], [3, true]);
  const bad = grade((a, b) => { b.cases[20].claimSupport = 'unsupported'; b.cases[20].grade = 'failure'; }).result;
  assert.deepEqual([bad.badStatementCases, bad.passMarkMet], [['Q03'], false]);
});

test('v12 counts a disagreement or an unasked question as not passed and reports it', () => {
  const split = grade(a => { a.cases[4].required[0].result = 'unmet'; a.cases[4].grade = 'partial'; });
  assert.equal(split.result.everyday.passed, 17); assert.deepEqual(split.disagreements.map(entry => entry.id), ['P05']);
  const stopped = grade(undefined, spec => ({ cases: spec.cases.map((entry, index) => ({ id: entry.id, status: index < 10 ? 'observed' : 'unexecuted' })) }));
  assert.deepEqual([stopped.result.everyday.passed, stopped.result.hard.passed, stopped.result.passMarkMet], [10, 0, false]);
  for (const change of [a => { a.cases.pop(); }, a => { a.cases[0].required[0].result = 'unreviewed'; }, a => { a.cases[0].claimSupport = 'unreviewed'; },
    a => { a.captureSha256 = 'b'.repeat(64); }, a => { a.reviewer.id = 'b'; }, a => { a.cases[0].forbidden[0].result = 'present'; }]) {
    assert.throws(() => grade(change), /ledger/);
  }
});

test('v12 command keeps the v1 default and refuses retries, subsets and outside settings', async () => {
  assert.equal(parseAcceptanceArguments(['verify']).setId, 'answer-acceptance-v1');
  assert.deepEqual(parseAcceptanceArguments(['--v12', 'capture', 'fixture']), { command: 'capture', label: 'fixture', setId: SET_ID });
  for (const args of [['--v13', 'verify'], ['--v12', '--v11', 'verify'], ['--v12', 'capture', 'fixture', '--retry'],
    ['--v12', 'capture', 'fixture', '--case'], ['--v12', '--provider', 'openai']]) assert.throws(() => parseAcceptanceArguments(args), /or --v12/);
  const { scripts } = JSON.parse(await readFile(resolve(root, 'package.json')));
  for (const command of ['verify', 'prepare']) assert.equal(scripts[`acceptance:${command}`], `node backend/scripts/answerAcceptance.js --v12 ${command}`);
  assert.match(V12_BASE_COMMIT, /^[a-f0-9]{40}$/);
});
