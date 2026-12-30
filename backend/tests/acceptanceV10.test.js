import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, createReviewTemplate,
  parseAcceptanceArguments, validateAcceptanceSpec, verifyFrozenFiles } from '../src/evaluation/acceptance.js';
import { V10_BASE_COMMIT, V10_PREPARED_ON, V10_PROTOCOLS, V10_CAPTURE_RESERVATION, V10_PREPARATION_PATHS,
  v10AppDrift, v10RequiredPaths, v10ReservationPath, reserveV10Freeze, reserveV10Capture,
  verifyV10CaptureReservation, validateV10SourceCheck, validateV10Receipt } from '../src/evaluation/acceptanceV10.js';
import { boundContextCheck } from '../src/evaluation/acceptanceV10Audit.js';
import { gradeV10 } from '../src/evaluation/acceptanceV10Grades.js';
import { v7Git } from '../src/evaluation/acceptanceV7.js';

const SET_ID = 'answer-acceptance-v10';
function fixture() {
  const make = (id, group, expected) => ({ id, group, question: `Fixture question ${id}?`, expected, risk: 'fixture',
    requiredEvidence: expected === 'answered' ? ['S3_BUCKET_EXAMPLE'] : [],
    required: [{ id: `${id}-R1`, text: 'Fixture fact.' }], forbidden: [{ id: `${id}-F1`, text: 'Fixture error.' }] });
  const number = value => String(value).padStart(2, '0');
  return { setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
    preparedOn: V10_PREPARED_ON, evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
    limitations: 'fixture', cases: [
      ...Array.from({ length: 18 }, (_, index) => make(`J${number(index + 1)}`, 'everyday', index < 13 ? 'answered' : 'abstained')),
      ...Array.from({ length: 6 }, (_, index) => make(`K${number(index + 1)}`, 'hard', index < 4 ? 'answered' : 'abstained'))] };
}
const options = { setId: SET_ID, evidenceIds: ['S3_BUCKET_EXAMPLE'] };
async function temporary(run) {
  const directory = await mkdtemp(resolve(tmpdir(), 'cloudrag-v10-'));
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

test('v10 stays bound to the rules it measured, rejects the changed app, and keeps two fixed question groups', () => {
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, { ...V10_PROTOCOLS }), { ...V10_PROTOCOLS });
  assert.throws(() => acceptanceProtocolIdentity(SET_ID), /frozen .*protocol/);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V10_PROTOCOLS, observationRequestProtocol: 'drift' }), /frozen .*protocol/);
  assert.deepEqual(validateAcceptanceSpec(fixture(), options), { cases: 24, criteria: 48 });
  for (const change of [spec => { spec.cases.pop(); }, spec => { spec.cases[0].group = 'hard'; },
    spec => { spec.cases[0].expected = 'abstained'; }, spec => { spec.cases.reverse(); }, spec => { spec.cases[3].forbidden = []; }]) {
    const spec = fixture(); change(spec);
    assert.throws(() => validateAcceptanceSpec(spec, options), /V10 requires/);
  }
});

test('v10 refuses any question already used in an earlier set', async () => {
  const history = await acceptanceQuestionHistory(SET_ID, await loadBaseline());
  assert.equal(history.priorAcceptanceQuestions.length, 162);
  for (const question of [history.priorAcceptanceQuestions.at(-1), history.developmentQuestions[0]]) {
    const spec = fixture(); spec.cases[0].question = `  ${question.toUpperCase()} `;
    assert.throws(() => validateAcceptanceSpec(spec, { ...options, ...history }), /reused/);
  }
});

test('v10 accepts evaluation work but refuses any app, settings, source or old-result change', () => {
  const base = { 'package.json': 'answerAcceptance.js --v9 verify answerAcceptance.js --v9 prepare start', 'README.md': 'old\n' };
  const next = { 'package.json': 'answerAcceptance.js --v10 verify answerAcceptance.js --v10 prepare start', 'README.md': 'old\nnew\n' };
  const check = (changes, after = next) => v10AppDrift(changes, path => Buffer.from(base[path]), path => Buffer.from(after[path]));
  assert.deepEqual(check([['A', 'docs/new.json'], ['A', 'evaluation/answer-acceptance-v10.json'], ['M', 'package.json'],
    ['M', 'README.md'], ['M', 'backend/src/evaluation/acceptance.js'], ['A', 'backend/src/evaluation/acceptanceV10.js']]), []);
  for (const [status, path] of [['M', 'backend/src/generation/service.js'], ['A', 'backend/src/generation/new.js'],
    ['M', 'config/generation.openai.json'], ['M', 'data/aws/Versioning.md'], ['M', 'frontend/src/main.jsx'], ['M', 'compose.db.yaml'],
    ['M', 'evaluation/answer-acceptance-v9.lock.json'], ['D', 'docs/old.json'], ['M', 'backend/src/evaluation/acceptanceV9.js']]) {
    assert.deepEqual(check([[status, path]]), [path]);
  }
  assert.deepEqual(check([['M', 'package.json']], { 'package.json': `${next['package.json']} extra` }), ['package.json']);
  assert.deepEqual(check([['M', 'README.md']], { 'README.md': 'rewritten\n' }), ['README.md']);
});

test('v10 locks the app, settings, sources, old evaluations and the database image', async () => {
  const paths = v10RequiredPaths();
  assert.deepEqual(paths, await acceptanceRequiredPaths(SET_ID));
  for (const path of [...V10_PREPARATION_PATHS, 'compose.db.yaml', 'package-lock.json', 'backend/src/generation/providerVersion.js',
    'frontend/src/reviewClarity.css', 'data/aws/Versioning.md', 'evaluation/answer-acceptance-v9.lock.json']) assert.ok(paths.includes(path), path);
  for (const path of ['README.md', 'AGENTS.md', '.env.example', 'evaluation/answer-acceptance-v10.lock.json']) assert.ok(!paths.includes(path), path);
  for (const path of paths) {
    const lock = { setId: SET_ID, frozenOn: V10_PREPARED_ON, algorithm: 'sha256', files: [{ path, sha256: '0'.repeat(64) }] };
    await assert.rejects(verifyFrozenFiles(lock, { setId: SET_ID }), error => !/Invalid frozen file path/.test(error.message), path);
  }
  await temporary(async rootDirectory => {
    const bytes = Buffer.from('one\r\ntwo\n');
    const lock = paths => ({ setId: SET_ID, frozenOn: V10_PREPARED_ON, algorithm: 'sha256', files: paths.map(path => ({ path, sha256: hash(bytes) })) });
    for (const path of ['compose.db.yaml', 'frontend/.gitattributes']) {
      await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
      assert.equal((await verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID })).length, 1);
    }
    for (const path of ['.env.local', 'compose.yaml', 'data/generated/x.json', 'evaluation/answer-acceptance-v10.lock.json']) {
      await assert.rejects(verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
    }
    await writeFile(resolve(rootDirectory, 'compose.db.yaml'), 'one\ntwo\n');
    await assert.rejects(verifyFrozenFiles(lock(['compose.db.yaml']), { rootDirectory, setId: SET_ID }), /Frozen identity changed/);
  });
});

test('v10 needs a complete source check by someone who did not write the questions', () => {
  const spec = fixture();
  const record = { kind: 'v10-source-check', preparedOn: V10_PREPARED_ON, preparationCommit: 'b'.repeat(40), questionsSentToApp: false,
    reviewer: { id: 'checker', separateFromAuthor: true, authoredQuestions: false }, humanReviewerCount: 0,
    cases: spec.cases.map(entry => ({ id: entry.id, verdict: 'confirmed',
      criteria: [...entry.required, ...entry.forbidden].map(item => ({ id: item.id, verified: true, basis: 'quoted source' })) })) };
  validateV10SourceCheck(record, spec);
  for (const change of [value => { value.cases.pop(); }, value => { value.cases[0].verdict = 'problem'; },
    value => { value.cases[0].criteria[0].basis = ''; }, value => { value.cases[0].criteria.pop(); },
    value => { value.reviewer.authoredQuestions = true; }, value => { value.reviewer.separateFromAuthor = false; }, value => { value.questionsSentToApp = true; }]) {
    const changed = structuredClone(record); change(changed);
    assert.throws(() => validateV10SourceCheck(changed, spec), /source check/);
  }
});

test('v10 needs every offline check to pass here and in a fresh clone', () => {
  const checks = ['npm run validate', 'npm test', 'npm run build'].flatMap(command =>
    ['project folder', 'fresh clone'].map(where => ({ command, where, passed: true })));
  const receipt = { kind: 'v10-offline-checks', checkedCommit: 'c'.repeat(40), checks, freshCloneBytesMatch: true };
  validateV10Receipt(receipt);
  for (const change of [value => { value.checks.pop(); }, value => { value.checks[1].passed = false; },
    value => { value.freshCloneBytesMatch = false; }, value => { value.checkedCommit = null; }]) {
    const changed = structuredClone(receipt); change(changed);
    assert.throws(() => validateV10Receipt(changed), /offline checks/);
  }
});

test('v10 can be locked once and run once, even from another checkout', async () => temporary(async parent => {
  const { directory, worktree } = await fixtureRepository(parent);
  await reserveV10Freeze({ setId: SET_ID, candidateCommit: 'a'.repeat(40) }, directory);
  await assert.rejects(reserveV10Freeze({ setId: SET_ID, candidateCommit: 'b'.repeat(40) }, worktree), /already reserved/);
  const identity = { setId: SET_ID, freezeSha256: 'a'.repeat(64) };
  await assert.rejects(reserveV10Capture(identity, '../escape', directory), /Invalid V10 capture/);
  await reserveV10Capture(identity, 'first', directory);
  const path = v10ReservationPath('capture', directory), before = await readFile(path);
  assert.equal(v10ReservationPath('capture', worktree), path);
  await verifyV10CaptureReservation(JSON.parse(before), directory);
  await rm(resolve(directory, V10_CAPTURE_RESERVATION));
  await assert.rejects(reserveV10Capture(identity, 'second', directory), /already reserved/);
  await assert.rejects(reserveV10Capture(identity, 'third', worktree), /already reserved/);
  assert.deepEqual(await readFile(path), before);
}));

test('v10 context check follows the locked rule version instead of the older helper value', () => {
  const name = 'J01:saved-context-shape-and-frozen-caps', protocol = 'document-scoped-context-1.2.0';
  const context = Object.fromEntries(['requestedDocuments', 'requestedAtoms', 'targetedQueries', 'queries', 'sourceOrigins', 'addedPointIds',
    'includedPointIds', 'budgetOmittedPointIds', 'omittedSupplements', 'omittedSupplementPointIds'].map(key => [key, []]));
  const good = { ...context, protocol, caps: { documents: 2, pointsPerDocument: 3, newPoints: 4 } };
  const other = { name: 'J01:other', passed: false };
  assert.deepEqual(boundContextCheck([{ name, passed: false }, other], good, protocol), [{ name, passed: true }, other]);
  for (const bad of [{ ...good, protocol: 'document-scoped-context-1.1.0' }, { ...good, caps: { ...good.caps, newPoints: 5 } }, { ...good, queries: null }]) {
    assert.equal(boundContextCheck([{ name, passed: true }], bad, protocol)[0].passed, false);
  }
});

test('v10 pass mark needs 16 everyday passes and no bad statement in either group', () => {
  assert.deepEqual(grade().result, { everyday: { passed: 18, total: 18 }, hard: { passed: 6, total: 6 },
    badStatementCases: [], passMarkMet: true });
  const fail = (ledgerValue, index) => { ledgerValue.cases[index].required[0].result = 'unmet'; ledgerValue.cases[index].grade = 'partial'; };
  assert.equal(grade((a, b) => [0, 1].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, true);
  assert.equal(grade((a, b) => [0, 1, 2].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, false);
  const hardOnly = grade((a, b) => [18, 19, 20].forEach(index => { fail(a, index); fail(b, index); })).result;
  assert.deepEqual([hardOnly.hard.passed, hardOnly.passMarkMet], [3, true]);
  const bad = grade((a, b) => { b.cases[20].claimSupport = 'unsupported'; b.cases[20].grade = 'failure'; }).result;
  assert.deepEqual([bad.badStatementCases, bad.passMarkMet], [['K03'], false]);
});

test('v10 counts a disagreement or an unasked question as not passed and reports it', () => {
  const split = grade(a => { a.cases[4].required[0].result = 'unmet'; a.cases[4].grade = 'partial'; });
  assert.equal(split.result.everyday.passed, 17); assert.deepEqual(split.disagreements.map(entry => entry.id), ['J05']);
  const stopped = grade(undefined, spec => ({ cases: spec.cases.map((entry, index) => ({ id: entry.id, status: index < 10 ? 'observed' : 'unexecuted' })) }));
  assert.deepEqual([stopped.result.everyday.passed, stopped.result.hard.passed, stopped.result.passMarkMet], [10, 0, false]);
  for (const change of [a => { a.cases.pop(); }, a => { a.cases[0].required[0].result = 'unreviewed'; }, a => { a.cases[0].claimSupport = 'unreviewed'; },
    a => { a.captureSha256 = 'b'.repeat(64); }, a => { a.reviewer.id = 'b'; }, a => { a.cases[0].forbidden[0].result = 'present'; }]) {
    assert.throws(() => grade(change), /ledger/);
  }
});

test('v10 command keeps the v1 default and refuses retries, subsets and outside settings', async () => {
  assert.equal(parseAcceptanceArguments(['verify']).setId, 'answer-acceptance-v1');
  assert.deepEqual(parseAcceptanceArguments(['--v10', 'capture', 'fixture']), { command: 'capture', label: 'fixture', setId: SET_ID });
  for (const args of [['--v14', 'verify'], ['--v10', '--v9', 'verify'], ['--v10', 'capture', 'fixture', '--retry'],
    ['--v10', 'capture', 'fixture', '--case'], ['--v10', '--provider', 'openai']]) assert.throws(() => parseAcceptanceArguments(args), /or --v10/);
  const { scripts } = JSON.parse(await readFile(resolve(root, 'package.json')));
  for (const command of ['verify', 'prepare']) assert.equal(scripts[`acceptance:${command}`], `node backend/scripts/answerAcceptance.js --v13 ${command}`);
  assert.match(V10_BASE_COMMIT, /^[a-f0-9]{40}$/);
});
