import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { acceptanceProtocolIdentity, acceptanceQuestionHistory, acceptanceRequiredPaths, createReviewTemplate,
  parseAcceptanceArguments, validateAcceptanceSpec, verifyFrozenFiles } from '../src/evaluation/acceptance.js';
import { V13_BASE_COMMIT, V13_PREPARED_ON, V13_PROTOCOLS, V13_CAPTURE_RESERVATION, V13_PREPARATION_PATHS,
  v13AppDrift, v13RequiredPaths, v13ReservationPath, reserveV13Freeze, reserveV13Capture,
  verifyV13CaptureReservation, validateV13SourceCheck, validateV13Receipt } from '../src/evaluation/acceptanceV13.js';
import { V12_PROTOCOLS } from '../src/evaluation/acceptanceV12.js';
import { captureAcceptanceSequence, createAcceptanceHttpTransport } from '../src/evaluation/acceptance.js';
import { v13MayContinue } from '../src/evaluation/acceptanceV13.js';
import { compactSchema, passageChoices, selectionPlan } from '../src/generation/compact.js';
import { renderAnswer } from '../src/generation/grounding.js';
import { loadValidators } from '../scripts/validateBaseline.js';
import { inspectV13SavedObservation, v13Metrics } from '../src/evaluation/acceptanceV13Audit.js';
import { boundContextCheck } from '../src/evaluation/acceptanceV10Audit.js';
import { gradeV13 } from '../src/evaluation/acceptanceV13Grades.js';
import { v7Git } from '../src/evaluation/acceptanceV7.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';

const SET_ID = 'answer-acceptance-v13';
function fixture() {
  const make = (id, group, expected) => ({ id, group, question: `Fixture question ${id}?`, expected, risk: 'fixture',
    requiredEvidence: expected === 'answered' ? ['S3_BUCKET_EXAMPLE'] : [],
    earlierQuestions: [], factHistory: 'new',
    required: [{ id: `${id}-R1`, text: 'Fixture fact.' }], forbidden: [{ id: `${id}-F1`, text: 'Fixture error.' }] });
  const number = value => String(value).padStart(2, '0');
  return { setId: SET_ID, kind: 'frozen-answer-quality-acceptance-candidate', authoredBy: 'implementing-agent-team',
    preparedOn: V13_PREPARED_ON, evaluationStarted: false, humanReviewerCount: 0, realParticipantCount: 0,
    limitations: 'fixture', cases: [
      ...Array.from({ length: 18 }, (_, index) => make(`W${number(index + 1)}`, 'everyday', index < 13 ? 'answered' : 'abstained')),
      ...Array.from({ length: 6 }, (_, index) => make(`Y${number(index + 1)}`, 'hard', index < 4 ? 'answered' : 'abstained'))] };
}
const options = { setId: SET_ID, evidenceIds: ['S3_BUCKET_EXAMPLE'] };
async function temporary(run) {
  const directory = await mkdtemp(resolve(tmpdir(), 'cloudrag-v13-'));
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
  return gradeV13({ spec, capture: capture(spec), captureSha256: 'a'.repeat(64), ledgers: [a, b] });
};

test('v13 stays bound to the rules it measured, rejects the changed app, and keeps two fixed question groups', () => {
  assert.deepEqual(acceptanceProtocolIdentity(SET_ID, { ...V13_PROTOCOLS }), { ...V13_PROTOCOLS });
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V13_PROTOCOLS, observationRequestProtocol: 'drift' }), /frozen .*protocol/);
  assert.equal(V13_PROTOCOLS.scopeRequestProtocol, 'scope-request-1.3.0');
  assert.equal(V13_PROTOCOLS.subjectRequestProtocol, 'subject-request-1.1.0');
  assert.equal(V13_PROTOCOLS.answerCheckProtocol, 'answer-check-1.2.0');
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V13_PROTOCOLS, scopeRequestProtocol: 'scope-request-1.4.0' }), /frozen scope-request protocol/);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V13_PROTOCOLS, subjectRequestProtocol: 'subject-request-1.0.0' }), /frozen subject-request protocol/);
  assert.throws(() => acceptanceProtocolIdentity(SET_ID, { ...V13_PROTOCOLS, answerCheckProtocol: 'answer-check-1.3.0' }), /frozen answer-check protocol/);
  assert.equal(Object.hasOwn(acceptanceProtocolIdentity('answer-acceptance-v12', { ...V12_PROTOCOLS }), 'answerCheckProtocol'), false);
  assert.deepEqual(validateAcceptanceSpec(fixture(), options), { cases: 24, criteria: 48 });
  for (const change of [spec => { spec.cases.pop(); }, spec => { spec.cases[0].group = 'hard'; },
    spec => { spec.cases[0].expected = 'abstained'; }, spec => { spec.cases.reverse(); }, spec => { spec.cases[3].forbidden = []; },
    spec => { spec.cases[0].factHistory = 'used'; }, spec => { spec.cases[0].earlierQuestions = ['v12:P07']; }, spec => { delete spec.cases[0].factHistory; }]) {
    const spec = fixture(); change(spec);
    assert.throws(() => validateAcceptanceSpec(spec, options), /V13 requires/);
  }
});

test('v13 refuses any question already used in an earlier set', async () => {
  const history = await acceptanceQuestionHistory(SET_ID, await loadBaseline());
  assert.equal(history.priorAcceptanceQuestions.length, 234);
  for (const question of [history.priorAcceptanceQuestions.at(-1), history.developmentQuestions[0]]) {
    const spec = fixture(); spec.cases[0].question = `  ${question.toUpperCase()} `;
    assert.throws(() => validateAcceptanceSpec(spec, { ...options, ...history }), /reused/);
  }
});

test('v13 accepts evaluation work but refuses any app, settings, source or old-result change', () => {
  const base = { 'package.json': 'answerAcceptance.js --v12 verify answerAcceptance.js --v12 prepare start', 'README.md': 'old\n' };
  const next = { 'package.json': 'answerAcceptance.js --v13 verify answerAcceptance.js --v13 prepare start', 'README.md': 'old\nnew\n' };
  const check = (changes, after = next) => v13AppDrift(changes, path => Buffer.from(base[path]), path => Buffer.from(after[path]));
  assert.deepEqual(check([['A', 'docs/new.json'], ['A', 'evaluation/answer-acceptance-v13.json'], ['M', 'package.json'],
    ['M', 'README.md'], ['M', 'backend/src/evaluation/acceptance.js'], ['A', 'backend/src/evaluation/acceptanceV13.js']]), []);
  for (const [status, path] of [['M', 'backend/src/generation/service.js'], ['A', 'backend/src/generation/new.js'],
    ['M', 'config/generation.openai.json'], ['M', 'data/aws/Versioning.md'], ['M', 'frontend/src/main.jsx'], ['M', 'compose.db.yaml'],
    ['M', 'evaluation/answer-acceptance-v12.lock.json'], ['M', 'data/evidence-registry.json'], ['M', 'backend/src/evaluation/acceptanceV10Grades.js'], ['D', 'docs/old.json'], ['M', 'backend/src/evaluation/acceptanceV12.js']]) {
    assert.deepEqual(check([[status, path]]), [path]);
  }
  assert.deepEqual(check([['M', 'package.json']], { 'package.json': `${next['package.json']} extra` }), ['package.json']);
  assert.deepEqual(check([['M', 'README.md']], { 'README.md': 'rewritten\n' }), ['README.md']);
});

test('v13 locks the app, settings, sources, old evaluations and the database image', async () => {
  const paths = v13RequiredPaths();
  assert.deepEqual(paths, await acceptanceRequiredPaths(SET_ID));
  for (const path of [...V13_PREPARATION_PATHS, 'compose.db.yaml', 'package-lock.json', 'backend/src/generation/scopeRequest.js', 'backend/src/generation/subjectRequest.js', 'backend/src/generation/answerCheck.js', 'backend/src/generation/unfinishedUploads.js',
    'frontend/src/reviewClarity.css', 'data/aws/Versioning.md', 'evaluation/answer-acceptance-v12.lock.json']) assert.ok(paths.includes(path), path);
  for (const path of ['README.md', 'AGENTS.md', '.env.example', 'evaluation/answer-acceptance-v13.lock.json']) assert.ok(!paths.includes(path), path);
  for (const path of paths) {
    const lock = { setId: SET_ID, frozenOn: V13_PREPARED_ON, algorithm: 'sha256', files: [{ path, sha256: '0'.repeat(64) }] };
    await assert.rejects(verifyFrozenFiles(lock, { setId: SET_ID }), error => !/Invalid frozen file path/.test(error.message), path);
  }
  await temporary(async rootDirectory => {
    const bytes = Buffer.from('one\r\ntwo\n');
    const lock = paths => ({ setId: SET_ID, frozenOn: V13_PREPARED_ON, algorithm: 'sha256', files: paths.map(path => ({ path, sha256: hash(bytes) })) });
    for (const path of ['compose.db.yaml', 'frontend/.gitattributes']) {
      await mkdir(dirname(resolve(rootDirectory, path)), { recursive: true }); await writeFile(resolve(rootDirectory, path), bytes);
      assert.equal((await verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID })).length, 1);
    }
    for (const path of ['.env.local', 'compose.yaml', 'data/generated/x.json', 'evaluation/answer-acceptance-v13.lock.json']) {
      await assert.rejects(verifyFrozenFiles(lock([path]), { rootDirectory, setId: SET_ID }), /Invalid frozen file path/);
    }
    await writeFile(resolve(rootDirectory, 'compose.db.yaml'), 'one\ntwo\n');
    await assert.rejects(verifyFrozenFiles(lock(['compose.db.yaml']), { rootDirectory, setId: SET_ID }), /Frozen identity changed/);
  });
});

test('v13 needs a complete source check by someone who did not write the questions', () => {
  const spec = fixture();
  const record = { kind: 'v13-source-check', preparedOn: V13_PREPARED_ON, preparationCommit: 'b'.repeat(40), questionsSentToApp: false,
    reviewer: { id: 'checker', separateFromAuthor: true, authoredQuestions: false }, humanReviewerCount: 0,
    cases: spec.cases.map(entry => ({ id: entry.id, verdict: 'confirmed',
      criteria: [...entry.required, ...entry.forbidden].map(item => ({ id: item.id, verified: true, basis: 'quoted source' })) })) };
  validateV13SourceCheck(record, spec);
  for (const change of [value => { value.cases.pop(); }, value => { value.cases[0].verdict = 'problem'; },
    value => { value.cases[0].criteria[0].basis = ''; }, value => { value.cases[0].criteria.pop(); },
    value => { value.reviewer.authoredQuestions = true; }, value => { value.reviewer.separateFromAuthor = false; }, value => { value.questionsSentToApp = true; }]) {
    const changed = structuredClone(record); change(changed);
    assert.throws(() => validateV13SourceCheck(changed, spec), /source check/);
  }
});

test('v13 needs every offline check to pass here and in a fresh clone', () => {
  const checks = ['npm run validate', 'npm test', 'npm run build'].flatMap(command =>
    ['project folder', 'fresh clone'].map(where => ({ command, where, passed: true })));
  const receipt = { kind: 'v13-offline-checks', checkedCommit: 'c'.repeat(40), checks, freshCloneBytesMatch: true };
  validateV13Receipt(receipt);
  for (const change of [value => { value.checks.pop(); }, value => { value.checks[1].passed = false; },
    value => { value.freshCloneBytesMatch = false; }, value => { value.checkedCommit = null; }]) {
    const changed = structuredClone(receipt); change(changed);
    assert.throws(() => validateV13Receipt(changed), /offline checks/);
  }
});

test('v13 can be locked once and run once, even from another checkout', async () => temporary(async parent => {
  const { directory, worktree } = await fixtureRepository(parent);
  await reserveV13Freeze({ setId: SET_ID, candidateCommit: 'a'.repeat(40) }, directory);
  await assert.rejects(reserveV13Freeze({ setId: SET_ID, candidateCommit: 'b'.repeat(40) }, worktree), /already reserved/);
  const identity = { setId: SET_ID, freezeSha256: 'a'.repeat(64) };
  await assert.rejects(reserveV13Capture(identity, '../escape', directory), /Invalid V13 capture/);
  await reserveV13Capture(identity, 'first', directory);
  const path = v13ReservationPath('capture', directory), before = await readFile(path);
  assert.equal(v13ReservationPath('capture', worktree), path);
  await verifyV13CaptureReservation(JSON.parse(before), directory);
  await rm(resolve(directory, V13_CAPTURE_RESERVATION));
  await assert.rejects(reserveV13Capture(identity, 'second', directory), /already reserved/);
  await assert.rejects(reserveV13Capture(identity, 'third', worktree), /already reserved/);
  assert.deepEqual(await readFile(path), before);
}));

test('v13 context check follows the locked rule version instead of the older helper value', () => {
  const name = 'W01:saved-context-shape-and-frozen-caps', protocol = 'document-scoped-context-1.3.0';
  const context = Object.fromEntries(['requestedDocuments', 'requestedAtoms', 'targetedQueries', 'queries', 'sourceOrigins', 'addedPointIds',
    'includedPointIds', 'budgetOmittedPointIds', 'omittedSupplements', 'omittedSupplementPointIds'].map(key => [key, []]));
  const good = { ...context, protocol, caps: { documents: 2, pointsPerDocument: 3, newPoints: 4 } };
  const other = { name: 'W01:other', passed: false };
  assert.deepEqual(boundContextCheck([{ name, passed: false }, other], good, protocol), [{ name, passed: true }, other]);
  for (const bad of [{ ...good, protocol: 'document-scoped-context-1.1.0' }, { ...good, caps: { ...good.caps, newPoints: 5 } }, { ...good, queries: null }]) {
    assert.equal(boundContextCheck([{ name, passed: true }], bad, protocol)[0].passed, false);
  }
});

// Saved answers from the app version v13 measures, and the versions just before it.
async function savedRuns() {
  const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunkMap = new Map();
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    for (const chunk of chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens })) chunkMap.set(chunk.pointId, chunk);
  }
  const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8')).cases;
  const [misleading, first, second, v12] = await Promise.all([read('docs/misleading-answers-development-run-2026-12-24.json'),
    read('docs/failed-uploads-development-run-2026-12-24.json'), read('docs/failed-uploads-second-development-run-2026-12-24.json'),
    read('docs/answer-acceptance-v12-results-v12-agent-review-2026-12-23-1.json')]);
  return { misleading, first, second, v12, chunkMap, documents: baseline.manifest.documents, validators: await loadValidators() };
}
// The development runs didn't save the model's raw choice, so rebuild one that fits the saved answer.
function choiceFor({ question, result }) {
  if (!result.usage) return undefined;
  const plan = selectionPlan(result.sources, question), required = new Set(plan.required.map(choice => choice.selectionId));
  const statusOnly = !compactSchema(result.sources, question).properties.selections;
  if (result.status === 'abstained' && !result.debug.answerCheck) return { status: 'abstained', ...(statusOnly ? {} : { selections: [] }) };
  const quoted = result.blocks.flatMap(block => block.citations).map(({ sourceId, quote }) =>
    passageChoices(result.sources).find(choice => choice.sourceId === sourceId && choice.text === quote).selectionId);
  // A withheld answer saves no quotes, so any full passage will do. Lines that only introduce a list aren't answers.
  const shown = choice => !/supports the following arguments:/.test(choice.text);
  const selections = result.status === 'answered' ? quoted.filter(id => !required.has(id)) : required.size ? [] : [plan.selectable.find(shown).selectionId];
  return { status: 'answered', ...(statusOnly ? {} : { selections }) };
}
function inspect(runs, entry, change = () => {}, selection = choiceFor(entry)) {
  const debug = entry.result.debug ?? {}, result = structuredClone(entry.result); change(result);
  const identity = { answerProtocol: debug.answerProtocol, answerContextProtocol: debug.answerContextProtocol, commandRequestProtocol: debug.commandRequestProtocol,
    observationRequestProtocol: debug.observationRequestProtocol, subjectRequestProtocol: debug.subjectRequestProtocol, answerCheckProtocol: debug.answerCheckProtocol ?? 'answer-check-1.2.0',
    datasetId: debug.datasetId, embeddingConfigId: debug.embeddingConfigId, topK: debug.topK, contextTokens: 32768, maxOutputTokens: 800 };
  const { checks, diagnostic } = inspectV13SavedObservation(entry, { result, serverElapsedMs: result.elapsedMs, transport: { elapsedMs: result.elapsedMs + 1 },
    ...(selection ? { selection } : {}), matchesExpectedStatus: result.status === entry.expected },
  { identity, chunkMap: runs.chunkMap, validateAnswer: runs.validators.GeneratedAnswer, documents: runs.documents });
  return { failed: checks.filter(check => !check.passed).map(check => check.name.split(':').slice(1).join(':')), diagnostic };
}

test('v13 audit accepts what the current app saved, including answers its second check withheld', async () => {
  const runs = await savedRuns(), find = (run, id) => runs[run].find(entry => entry.id === id);
  // D3 was saved before the last force_destroy fix, so its saved list of omitted passages differs, and only that.
  for (const entry of runs.second) assert.deepEqual(inspect(runs, entry).failed,
    entry.id === 'D3' ? ['reserved-excluded-and-unresolved-atoms-match-saved-diagnostics'] : [], entry.id);
  const declinedBy = (run, id) => inspect(runs, find(run, id)).diagnostic.declinedBy;
  assert.deepEqual([['second', 'K2'], ['second', 'M1'], ['second', 'D3'], ['misleading', 'P14'], ['misleading', 'L17'], ['misleading', 'V06']]
    .map(([run, id]) => declinedBy(run, id)), [null, 'model', 'answer-check', 'answer-check', 'subject-request', 'first-check']);

  const wire = 'saved-selector-grounding-replay-is-exact', check = 'answer-check-record-matches-the-answer';
  const withheld = find('misleading', 'P14'), answered = find('second', 'K2');
  assert.deepEqual(inspect(runs, withheld, result => { result.debug.answerCheck.verdict = 'answered'; }).failed, [wire]);
  assert.deepEqual(inspect(runs, withheld, result => { result.reason = 'Something else.'; }).failed, [wire]);
  assert.deepEqual(inspect(runs, answered, result => { result.debug.answerCheck.verdict = 'not_answered'; }).failed, [wire]);
  assert.deepEqual(inspect(runs, answered, result => { delete result.debug.answerCheck; }).failed, [check]);
  assert.deepEqual(inspect(runs, answered, result => { result.debug.answerCheck.verdict = 'maybe'; }).failed, [check]);
  assert.deepEqual(inspect(runs, answered, result => { result.debug.answerCheck.usage.inputTokens = 0; }).failed, [check]);
  assert.deepEqual(inspect(runs, answered, result => { result.debug.answerCheck.usage.provider = 'ollama'; }).failed, [check]);
  assert.deepEqual(inspect(runs, answered, result => { result.debug.answerCheckProtocol = 'answer-check-1.1.0'; }).failed, ['answer-check-version-matches-lock']);
});

test('v13 audit expects no second request when only an example was chosen for an unset value', async () => {
  const runs = await savedRuns(), saved = runs.v12.find(entry => entry.id === 'P07');
  const reason = 'The passages found show an example, but don\'t say what happens when a setting is left out.';
  const declined = result => { Object.assign(result, { status: 'abstained', reason, blocks: [], answer: reason }); result.debug.answerCheckProtocol = 'answer-check-1.2.0'; };
  // The saved list of offered passages is from older rules; it isn't what this test is about.
  const failed = change => inspect(runs, saved, change, saved.selection).failed.filter(name => name !== 'reserved-excluded-and-unresolved-atoms-match-saved-diagnostics');
  assert.deepEqual(failed(declined), []);
  assert.equal(inspect(runs, saved, declined, saved.selection).diagnostic.declinedBy, 'example-only');
  assert.deepEqual(failed(result => { declined(result); result.debug.answerCheck = { verdict: 'not_answered', usage: saved.result.usage }; }), ['answer-check-record-matches-the-answer']);
  assert.ok(failed(result => { result.debug.answerCheckProtocol = 'answer-check-1.2.0'; }).includes('saved-selector-grounding-replay-is-exact'));
});

test('v13 metrics count both OpenAI requests for each question', async () => {
  const runs = await savedRuns(), cases = runs.second.map(entry => inspect(runs, entry).diagnostic);
  const metrics = v13Metrics([...cases, { id: 'timeout', error: 'GENERATION_TIMEOUT' }]);
  // Ten questions, one declined by the model before any check: the record says 19 requests.
  assert.deepEqual([metrics.scheduled, metrics.errors, metrics.modelRequests, metrics.answerCheckRequests, metrics.openAiRequests], [11, 1, 10, 9, 19]);
  assert.deepEqual([metrics.inputTokens, metrics.outputTokens], [27282, 671]);
});

test('v13 counts one failed question and carries on, but stops for anything wrong with the setup', async () => {
  const waits = [], ready = async () => ({ httpStatus: 200 }), pause = async ms => { waits.push(ms); };
  for (const code of ['ANSWER_FAILED', 'GENERATION_TIMEOUT', 'REQUEST_TIMEOUT', 'API_RATE_LIMITED']) assert.equal(await v13MayContinue(code, ready, { pause }), true, code);
  // Only a rate limit waits, so the next question isn't sent inside the same limit.
  assert.deepEqual(waits, [60_000]);
  for (const code of ['API_BILLING_BLOCKED', 'API_AUTHENTICATION_FAILED', 'API_KEY_MISSING', 'API_MODEL_UNAVAILABLE', 'MODEL_IDENTITY_MISMATCH',
    'SERVICES_UNAVAILABLE', 'INVALID_SSE', 'HTTP_ERROR', 'CAPTURE_FAILED', undefined]) assert.equal(await v13MayContinue(code, ready, { pause }), false, code);
  let tries = 0;
  assert.equal(await v13MayContinue('ANSWER_FAILED', async () => { if (++tries < 3) throw new Error('busy'); }, { pause }), true);
  assert.equal(await v13MayContinue('ANSWER_FAILED', async () => { throw new Error('Qdrant is down'); }, { pause }), false);
});

test('v13 run sends real saved answers through the app route, keeps one error and asks every later question once', async () => {
  const runs = await savedRuns(), validators = runs.validators, asked = [];
  const run = async (failure, mayContinue) => {
    asked.length = 0;
    const service = { info: { provider: 'openai', model: 'fixture' }, async ready() { return { ready: true }; },
      async answer(question, { emit }) {
        asked.push(question);
        if (asked.length === 3) throw Object.assign(new Error('private detail'), { code: failure });
        const { result } = runs.second.find(entry => entry.question === question);
        await emit('sources', { sources: result.sources, debug: result.debug });
        for (const block of result.blocks) await emit('delta', { text: renderAnswer({ status: 'answered', blocks: [block] }) + '\n\n' });
        await emit('done', result);
      } };
    const transport = await createAcceptanceHttpTransport({ service, inspectSelections: () => [choiceFor(runs.second[asked.length - 1])] });
    try { return await captureAcceptanceSequence({ cases: runs.second }, { transport, validators, mayContinue: code => mayContinue(code, () => transport.ready()) }); }
    finally { await transport.close(); }
  };
  const kept = await run('INVALID_RESPONSE', v13MayContinue);
  assert.deepEqual(asked, runs.second.map(entry => entry.question));
  assert.deepEqual([kept.complete, kept.stoppedBecause, kept.cases.map(entry => entry.status).join()], [true, undefined, 'observed,observed,error,' + Array(7).fill('observed').join()]);
  assert.deepEqual([kept.cases[2].code, kept.cases[2].runContinued, kept.cases[2].result], ['ANSWER_FAILED', true, undefined]);
  assert.equal(JSON.stringify(kept).includes('private detail'), false);
  kept.cases.forEach((observation, index) => { if (index !== 2) assert.deepEqual(observation.result, runs.second[index].result); });

  const stopped = await run('API_BILLING_BLOCKED', v13MayContinue);
  assert.deepEqual([asked.length, stopped.complete, stopped.stoppedBecause, stopped.cases[2].runContinued], [3, false, 'API_BILLING_BLOCKED', false]);
  assert.ok(stopped.cases.slice(3).every(entry => entry.status === 'unexecuted'));
});

test('v13 pass mark needs 16 everyday passes and no bad statement in either group', () => {
  assert.deepEqual(grade().result, { everyday: { passed: 18, total: 18 }, hard: { passed: 6, total: 6 },
    badStatementCases: [], errorCases: [],
    byFactHistory: { new: { passed: 24, total: 24 }, used: { passed: 0, total: 0 }, corrected: { passed: 0, total: 0 } }, passMarkMet: true });
  const fail = (ledgerValue, index) => { ledgerValue.cases[index].required[0].result = 'unmet'; ledgerValue.cases[index].grade = 'partial'; };
  assert.equal(grade((a, b) => [0, 1].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, true);
  assert.equal(grade((a, b) => [0, 1, 2].forEach(index => { fail(a, index); fail(b, index); })).result.passMarkMet, false);
  const hardOnly = grade((a, b) => [18, 19, 20].forEach(index => { fail(a, index); fail(b, index); })).result;
  assert.deepEqual([hardOnly.hard.passed, hardOnly.passMarkMet], [3, true]);
  const bad = grade((a, b) => { b.cases[20].claimSupport = 'unsupported'; b.cases[20].grade = 'failure'; }).result;
  assert.deepEqual([bad.badStatementCases, bad.passMarkMet], [['Y03'], false]);
});

test('v13 counts a disagreement or an unasked question as not passed and reports it', () => {
  const split = grade(a => { a.cases[4].required[0].result = 'unmet'; a.cases[4].grade = 'partial'; });
  assert.equal(split.result.everyday.passed, 17); assert.deepEqual(split.disagreements.map(entry => entry.id), ['W05']);
  const stopped = grade(undefined, spec => ({ cases: spec.cases.map((entry, index) => ({ id: entry.id, status: index < 10 ? 'observed' : 'unexecuted' })) }));
  assert.deepEqual([stopped.result.everyday.passed, stopped.result.hard.passed, stopped.result.passMarkMet], [10, 0, false]);
  for (const change of [a => { a.cases.pop(); }, a => { a.cases[0].required[0].result = 'unreviewed'; }, a => { a.cases[0].claimSupport = 'unreviewed'; },
    a => { a.captureSha256 = 'b'.repeat(64); }, a => { a.reviewer.id = 'b'; }, a => { a.cases[0].forbidden[0].result = 'present'; }]) {
    assert.throws(() => grade(change), /ledger/);
  }
});

test('v13 treats an error as one miss and reports each kind of fact separately', () => {
  const failed = index => spec => ({ cases: spec.cases.map((entry, at) => ({ id: entry.id, status: at === index ? 'error' : 'observed' })) });
  const miss = index => (a, b) => [a, b].forEach(value => { value.cases[index].required[0].result = 'unmet'; value.cases[index].claimSupport = 'not_applicable'; value.cases[index].grade = 'failure'; });
  const one = grade(miss(4), failed(4)).result;
  assert.deepEqual([one.everyday.passed, one.badStatementCases, one.passMarkMet], [17, [], true]);
  // Even a mistaken pass from both graders can't turn an error into an answer.
  assert.equal(grade(undefined, failed(4)).result.everyday.passed, 17);
  const split = grade((a, b, spec) => {
    spec.cases[4].factHistory = 'corrected'; spec.cases[5].factHistory = 'corrected'; spec.cases[6].factHistory = 'used'; miss(4)(a, b);
  }).result.byFactHistory;
  assert.deepEqual(split, { new: { passed: 21, total: 21 }, used: { passed: 1, total: 1 }, corrected: { passed: 1, total: 2 } });
});

test('v13 command keeps the v1 default and refuses retries, subsets and outside settings', async () => {
  assert.equal(parseAcceptanceArguments(['verify']).setId, 'answer-acceptance-v1');
  assert.deepEqual(parseAcceptanceArguments(['--v13', 'capture', 'fixture']), { command: 'capture', label: 'fixture', setId: SET_ID });
  for (const args of [['--v14', 'verify'], ['--v13', '--v12', 'verify'], ['--v13', 'capture', 'fixture', '--retry'],
    ['--v13', 'capture', 'fixture', '--case'], ['--v13', '--provider', 'openai']]) assert.throws(() => parseAcceptanceArguments(args), /or --v13/);
  const { scripts } = JSON.parse(await readFile(resolve(root, 'package.json')));
  for (const command of ['verify', 'prepare']) assert.equal(scripts[`acceptance:${command}`], `node backend/scripts/answerAcceptance.js --v13 ${command}`);
  assert.match(V13_BASE_COMMIT, /^[a-f0-9]{40}$/);
});
