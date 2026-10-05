import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { root, hash, loadValidators, loadBaseline } from '../scripts/validateBaseline.js';
import { writeNewJson } from '../src/evaluation/acceptance.js';
import { validateSyntheticSpec, createSyntheticReviewTemplate, compareCheckpointBytes, verifySyntheticFrozenFiles,
  reserveSyntheticRun, compareExpected, projectReviewReport, sanitizedSyntheticCode, decodeSyntheticResponse,
  createSyntheticHttpTransport, captureSyntheticSequence, parseSyntheticArguments, validateSyntheticCandidate, SYNTHETIC_SET_ID,
  SYNTHETIC_PREPARED_ON, SYNTHETIC_CHECKPOINT, SYNTHETIC_PATHS } from '../src/evaluation/syntheticTasks.js';
import { createVersioningReviewService } from '../src/review/service.js';
import { createPublicAccessReviewService } from '../src/review/publicAccessService.js';
import { createRetentionReviewService } from '../src/review/retentionService.js';

const validators = await loadValidators();
const draft = () => readFile(resolve(root, SYNTHETIC_PATHS.set), 'utf8').then(JSON.parse);
const baseline = await loadBaseline();
const options = { validators, evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId) };
async function temporary(callback) {
  const parent = resolve(root, '.scratch');
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, 'cloudrag-synthetic-'));
  try { return await callback(directory); }
  finally {
    assert.equal(dirname(directory), parent);
    assert.match(directory.slice(parent.length + 1), /^cloudrag-synthetic-/);
    await rm(directory, { recursive: true, force: true });
  }
}
const lockFor = (files, checkpointFiles = []) => ({ setId: SYNTHETIC_SET_ID, frozenOn: SYNTHETIC_PREPARED_ON,
  algorithm: 'sha256', checkpointCommit: SYNTHETIC_CHECKPOINT, files, checkpointFiles });
const abstention = (reason = 'Synthetic unsupported task.') => ({ status: 'abstained', reason, blocks: [], answer: reason, sources: [], elapsedMs: 1 });
const sse = frames => new Response(frames.map(({ event, data }) => `event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`).join(''),
  { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8' } });

test('synthetic preparation enforces exact composition, order, blank metadata and original question strings', async () => {
  const spec = await draft();
  const summary = validateSyntheticSpec(spec, options);
  assert.equal(summary.cases, 30); assert.equal(summary.questions, 18); assert.equal(summary.deterministicReviews, 12);
  for (const change of [value => { value.evaluationStarted = true; }, value => { value.realParticipantCount = 1; }, value => { value.humanReviewerCount = 1; },
    value => { value.preparedOn = '2026-10-04'; }, value => { value.cases.pop(); },
    value => { [value.cases[0], value.cases[1]] = [value.cases[1], value.cases[0]]; },
    value => { value.cases[0].expected.status = 'abstained'; }]) {
    const changed = structuredClone(spec); change(changed);
    assert.throws(() => validateSyntheticSpec(changed, options));
  }
  const question = spec.cases[0].input.question;
  assert.throws(() => validateSyntheticSpec(spec, { ...options, priorQuestions: [`  ${question.toUpperCase().replaceAll(' ', '\n')}  `] }), /question reused/);
  const duplicate = structuredClone(spec); duplicate.cases[1].input.question = ` ${question.toUpperCase()} `;
  assert.throws(() => validateSyntheticSpec(duplicate, options), /Duplicate normalized question/);
});

test('candidate claims must equal the verified profile and all three historical protocols', async () => {
  const spec = await draft();
  const identity = { provider: 'openai', model: 'gpt-4.1-mini-2025-04-14', promptVersion: '3.1.0',
    answerProtocol: 'source-selections-1.2.0', commandRequestProtocol: 'command-request-1.0.0',
    answerContextProtocol: 'document-scoped-context-1.0.0', topK: 5 };
  validateSyntheticCandidate(spec, identity);
  for (const key of Object.keys(spec.candidate)) {
    const changed = structuredClone(spec); changed.candidate[key] = key === 'topK' ? 50 : 'invented';
    assert.throws(() => validateSyntheticCandidate(changed, identity), /candidate metadata/);
  }
});

test('strict existing review request contracts reject file/provider switches and absent/unknown contradictions', async () => {
  const spec = await draft(), index = spec.cases.findIndex(entry => entry.kind === 'versioning-review');
  const extra = structuredClone(spec); extra.cases[index].input.generationConfigPath = '.env.local';
  assert.throws(() => validateSyntheticSpec(extra, options), /documented-review request/);
  const unknown = structuredClone(spec); unknown.cases[index].input.providerVersion = 'latest';
  assert.throws(() => validateSyntheticSpec(unknown, options), /documented-review request/);
  const retention = structuredClone(spec), retentionIndex = spec.cases.findIndex(entry => entry.kind === 'retention-review');
  retention.cases[retentionIndex].input.noncurrentExpirationState = 'absent'; retention.cases[retentionIndex].input.noncurrentDays = 23;
  assert.throws(() => validateSyntheticSpec(retention, options), /documented-review request/);
  const arbitraryExpected = structuredClone(spec); arbitraryExpected.cases[index].expected.secret = 'untrusted';
  assert.throws(() => validateSyntheticSpec(arbitraryExpected, options), /bounded expected review fields/);
});

test('criteria and registered evidence cannot silently collide or invent coverage', async () => {
  const spec = await draft();
  const duplicate = structuredClone(spec); duplicate.cases[1].required[0].id = duplicate.cases[0].required[0].id;
  assert.throws(() => validateSyntheticSpec(duplicate, options), /criterion/);
  const missing = structuredClone(spec); missing.cases[0].requiredEvidence = [];
  assert.throws(() => validateSyntheticSpec(missing, options), /registered evidence/);
  const unknown = structuredClone(spec); unknown.cases[0].requiredEvidence.push('UNREGISTERED');
  assert.throws(() => validateSyntheticSpec(unknown, options), /registered evidence/);
});

test('template binds every case and criterion without synthesized grades or human identity', async () => {
  const spec = await draft(), template = createSyntheticReviewTemplate(spec);
  assert.deepEqual(template, JSON.parse(await readFile(resolve(root, SYNTHETIC_PATHS.template), 'utf8')));
  assert.equal(template.independentAcceptance, false); assert.equal(template.realParticipantCount, 0);
  assert.equal(template.reviewer.independenceAttestation, null); assert.equal(template.ownerIndependenceVerification, null);
  assert.equal(template.decision, 'pending');
  for (const entry of template.cases) {
    assert.equal(entry.grade, 'unreviewed'); assert.equal(entry.status, 'unreviewed');
    assert.equal(entry.claimSupport, 'unreviewed'); assert.equal(entry.citationProvenance, 'unreviewed'); assert.equal(entry.relevance, 'unreviewed');
    assert.ok([...entry.required, ...entry.forbidden].every(criterion => criterion.result === 'unreviewed' && criterion.note === ''));
  }
});

test('checkpoint permits only literal bytes or recorded frontend CRLF/LF conversion', () => {
  const lf = Buffer.from('body { color: blue; }\n'), crlf = Buffer.from('body { color: blue; }\r\n');
  assert.equal(compareCheckpointBytes('frontend/src/review.css', lf, lf).conversion, null);
  const converted = compareCheckpointBytes('frontend/src/review.css', crlf, lf);
  assert.equal(converted.conversion, 'crlf-to-lf-only'); assert.equal(converted.workingSha256, hash(crlf)); assert.equal(converted.gitSha256, hash(lf));
  for (const path of ['backend/src/server/app.js', 'config/generation.openai.json', 'data/terraform/source.md', 'package.json']) {
    assert.throws(() => compareCheckpointBytes(path, crlf, lf), /differs from checkpoint/);
  }
  assert.throws(() => compareCheckpointBytes('frontend/src/review.css', Buffer.from('body { color: red; }\n'), lf), /differs from checkpoint/);
  assert.throws(() => compareCheckpointBytes('frontend/src/picture.png', Buffer.from([0xff, 0x0d, 0x0a]), Buffer.from([0xff, 0x0a])), /differs from checkpoint/);
});

test('freeze preserves exact mixed bytes and rejects drift, missing checkpoint proof or tampered proof', async () => temporary(async directory => {
  await mkdir(resolve(directory, 'backend')); await mkdir(resolve(directory, 'frontend'));
  const source = Buffer.from('source\r\n'), frontend = Buffer.from('style\r\n'), committedFrontend = Buffer.from('style\n');
  await writeFile(resolve(directory, 'backend/fixture.js'), source); await writeFile(resolve(directory, 'frontend/fixture.css'), frontend);
  const files = [{ path: 'backend/fixture.js', sha256: hash(source) }, { path: 'frontend/fixture.css', sha256: hash(frontend) }];
  const proofs = files.map(({ path }) => ({ path, ...compareCheckpointBytes(path, path.startsWith('backend') ? source : frontend,
    path.startsWith('backend') ? source : committedFrontend) }));
  const settings = { rootDirectory: directory, requiredPaths: files.map(entry => entry.path), checkpointPaths: files.map(entry => entry.path),
    readCheckpoint: path => path.startsWith('backend') ? source : committedFrontend };
  const snapshots = await verifySyntheticFrozenFiles(lockFor(files, proofs), settings);
  assert.deepEqual(Buffer.from(snapshots[0].content, 'base64'), source);
  assert.deepEqual(Buffer.from(snapshots[1].content, 'base64'), frontend);
  await assert.rejects(verifySyntheticFrozenFiles(lockFor(files, proofs.slice(1)), settings), /Missing unchanged checkpoint/);
  const badProof = structuredClone(proofs); badProof[1].conversion = null;
  await assert.rejects(verifySyntheticFrozenFiles(lockFor(files, badProof), settings), /Checkpoint proof changed/);
  await writeFile(resolve(directory, 'backend/fixture.js'), 'normalized source\n');
  await assert.rejects(verifySyntheticFrozenFiles(lockFor(files, proofs), settings), /frozen identity changed/);
}));

test('freeze rejects private paths, traversal, original-lock self binding and escaping junctions', async () => temporary(async directory => {
  await mkdir(resolve(directory, 'data')); await writeFile(resolve(directory, 'data/fixture.json'), 'public');
  const entry = { path: 'data/fixture.json', sha256: hash('public') };
  await assert.rejects(verifySyntheticFrozenFiles(lockFor([entry, entry]), { rootDirectory: directory }), /Duplicate frozen/);
  await assert.rejects(verifySyntheticFrozenFiles(lockFor([entry]), { rootDirectory: directory, requiredPaths: ['docs/missing.md'] }), /Missing synthetic frozen/);
  for (const path of ['.env.local', 'data/../.env.local', 'data/private.key', 'data/secrets/key.json', 'data/generated/chunks.json',
    'evaluation/results/capture.json', 'frontend/dist/bundle.js', 'data/.hidden/file.json', SYNTHETIC_PATHS.lock, '../escape.json']) {
    await assert.rejects(verifySyntheticFrozenFiles(lockFor([{ ...entry, path }]), { rootDirectory: directory }), /Invalid public synthetic frozen path/);
  }
  await mkdir(resolve(directory, 'secrets')); await writeFile(resolve(directory, 'secrets/private.json'), 'public');
  await symlink(resolve(directory, 'secrets'), resolve(directory, 'data/linked'), 'junction');
  await assert.rejects(verifySyntheticFrozenFiles(lockFor([{ ...entry, path: 'data/linked/private.json' }]), { rootDirectory: directory }), /Invalid public synthetic frozen path/);
}));

test('only the three empty public checkpoint placeholders may use the .gitkeep dotfile name', async () => temporary(async directory => {
  const paths = ['backend/src/chunking/.gitkeep', 'backend/src/embeddings/.gitkeep', 'backend/src/retrieval/.gitkeep'];
  for (const path of paths) {
    await mkdir(dirname(resolve(directory, path)), { recursive: true });
    await writeFile(resolve(directory, path), Buffer.alloc(0));
  }
  const entries = paths.map(path => ({ path, sha256: hash(Buffer.alloc(0)) }));
  const proofs = paths.map(path => ({ path, ...compareCheckpointBytes(path, Buffer.alloc(0), Buffer.alloc(0)) }));
  const settings = { rootDirectory: directory, requiredPaths: paths, checkpointPaths: paths, readCheckpoint: () => Buffer.alloc(0) };
  const snapshots = await verifySyntheticFrozenFiles(lockFor(entries, proofs), settings);
  assert.equal(snapshots.length, 3);
  assert.ok(snapshots.every(snapshot => Buffer.from(snapshot.content, 'base64').length === 0));
  for (const path of ['backend/src/chunking/.env.json', 'backend/src/chunking/.gitkeep.json',
    'backend/src/server/.gitkeep', 'backend/src/.hidden/.gitkeep', 'data/.gitkeep', 'backend/secrets/.gitkeep']) {
    await assert.rejects(verifySyntheticFrozenFiles(lockFor([{ path, sha256: hash(Buffer.alloc(0)) }]), { rootDirectory: directory }), /Invalid public synthetic frozen path/);
  }
  await writeFile(resolve(directory, paths[0]), 'unexpected scaffold content');
  await assert.rejects(verifySyntheticFrozenFiles(lockFor([{ path: paths[0], sha256: hash('unexpected scaffold content') }]),
    { rootDirectory: directory }), /scaffold placeholders must remain empty/);
}));

test('run reservations and create-only writes never overwrite prior observations', async () => temporary(async directory => {
  const reservations = await Promise.allSettled([reserveSyntheticRun('first', { rootDirectory: directory }), reserveSyntheticRun('first', { rootDirectory: directory })]);
  assert.equal(reservations.filter(result => result.status === 'fulfilled').length, 1);
  const run = reservations.find(result => result.status === 'fulfilled').value;
  const path = resolve(run, 'capture.json'); await writeNewJson(path, { original: true });
  await assert.rejects(writeNewJson(path, { original: false }), { code: 'EEXIST' });
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), { original: true });
  await assert.rejects(reserveSyntheticRun('../escape', { rootDirectory: directory }), /simple synthetic run label/);
}));

test('mechanical projection compares full ordered arrays and preserves a mismatched result as evidence', () => {
  const result = { status: 'requirement_conflict', sources: [{ sourceId: 'P1' }, { sourceId: 'P2' }], missingInformation: ['unknown'],
    findings: [{ flag: 'block_public_acls', proposedValue: false, comparison: 'conflict', effectWhenEnabled: 'Full source effect.', sourceId: 'P1' }] };
  const keys = ['status', 'sourceIds', 'findings', 'missingInformationCount'];
  const expected = projectReviewReport(result, keys);
  assert.deepEqual(expected, { status: 'requirement_conflict', sourceIds: ['P1', 'P2'],
    findings: [{ flag: 'block_public_acls', proposedValue: false, comparison: 'conflict' }], missingInformationCount: 1 });
  assert.equal(compareExpected({ kind: 'public-access-review', expected }, result).matches, true);
  assert.equal(compareExpected({ kind: 'public-access-review', expected: { ...expected, sourceIds: ['P2', 'P1'] } }, result).matches, false);
  assert.equal(compareExpected({ kind: 'public-access-review', expected: { ...expected, findings: [] } }, result).matches, false);
});

test('SSE requires one final done, validated answer rendering and complete matching deltas', async () => {
  const result = abstention('This test stays unsupported.');
  const decoded = await decodeSyntheticResponse('question', sse([{ event: 'status', data: { stage: 'retrieving' } }, { event: 'done', data: result }]), validators);
  assert.deepEqual(decoded.result, result); assert.match(decoded.rawBody, /event: done\r\n/);
  for (const frames of [[], [{ event: 'done', data: result }, { event: 'done', data: result }],
    [{ event: 'done', data: result }, { event: 'status', data: { stage: 'generating' } }],
    [{ event: 'delta', data: { text: 'unreleased text' } }, { event: 'done', data: result }],
    [{ event: 'done', data: { ...result, answer: 'altered rendering' } }]]) {
    await assert.rejects(decodeSyntheticResponse('question', sse(frames), validators), { code: 'INVALID_SSE' });
  }
  await assert.rejects(decodeSyntheticResponse('question', new Response('event: done\ndata: {}', { headers: { 'content-type': 'text/event-stream' } }), validators), { code: 'INVALID_SSE' });
});

test('provider errors retain only allowlisted code, with no raw message/body', async () => {
  const response = sse([{ event: 'status', data: { stage: 'generating' } },
    { event: 'error', data: { code: 'API_BILLING_BLOCKED', message: 'private fixture diagnostic' } }]);
  await assert.rejects(decodeSyntheticResponse('question', response, validators), error => {
    assert.equal(error.code, 'API_BILLING_BLOCKED');
    assert.equal(JSON.stringify(error.events).includes('private fixture'), false);
    assert.equal(error.rawBody, undefined); return true;
  });
  assert.equal(sanitizedSyntheticCode({ code: 'private-token', message: 'private fixture' }), 'CAPTURE_FAILED');
});

test('sequence stops after one error, keeps prior mismatches and never sends gold/expected to transport', async () => {
  const calls = [], saved = [], cases = ['Q01', 'Q02', 'Q03'].map(id => ({ id, kind: 'question', input: { question: id }, expected: { status: 'answered' }, requiredEvidence: ['SECRET_GOLD'] }));
  const transport = { async request(request) {
    calls.push(request); assert.deepEqual(Object.keys(request).sort(), ['input', 'kind']);
    if (calls.length === 2) throw Object.assign(new Error('private fixture'), { code: 'API_RATE_LIMITED' });
    return { result: abstention(), events: [], transport: { elapsedMs: 1 } };
  } };
  const capture = await captureSyntheticSequence({ cases }, { transport, validators, onObservation: async record => saved.push(record) });
  assert.equal(calls.length, 2); assert.equal(capture.complete, false); assert.equal(capture.stoppedBecause, 'API_RATE_LIMITED');
  assert.equal(capture.cases[0].matchesExpected, false); assert.equal(capture.cases[1].status, 'error'); assert.equal(capture.cases[2].status, 'unexecuted');
  assert.deepEqual(saved, capture.cases); assert.equal(JSON.stringify(capture).includes('private fixture'), false);
});

test('input echo mismatch stops the sequence without rewriting or retrying the report', async () => {
  const input = { providerVersion: '6.66.0', currentState: 'Enabled', proposedState: 'Disabled', inputLocation: 'synthetic.tf:10' };
  let calls = 0;
  const entry = { id: 'V01', kind: 'versioning-review', input, expected: { status: 'restriction_detected' } };
  const result = await captureSyntheticSequence({ cases: [entry, { ...entry, id: 'V02' }] }, { validators,
    transport: { async request() { calls++; return { result: { input: { ...input, inputLocation: 'other.tf' } } }; } } });
  assert.equal(calls, 1); assert.equal(result.stoppedBecause, 'INPUT_ECHO_MISMATCH'); assert.equal(result.cases[1].status, 'unexecuted');
});

test('fresh ephemeral HTTP transport exercises existing SSE and all three deterministic POST routes without models', async () => {
  let answers = 0;
  const service = { info: { provider: 'test', model: 'fake' }, async ready() { return { ready: true }; },
    async answer(question, { emit }) { answers++; await emit('done', abstention(question)); } };
  const transport = await createSyntheticHttpTransport({ service, reviewService: await createVersioningReviewService(),
    publicAccessReviewService: await createPublicAccessReviewService(), retentionReviewService: await createRetentionReviewService() });
  try {
    assert.equal((await transport.ready()).length, 4);
    const spec = await draft();
    const chosen = [spec.cases[0], ...['versioning-review', 'public-access-review', 'retention-review'].map(kind => spec.cases.find(entry => entry.kind === kind))];
    const capture = await captureSyntheticSequence({ cases: chosen }, { transport, validators });
    assert.equal(capture.complete, true); assert.equal(answers, 1);
    assert.equal(capture.cases[0].transport.route, '/api/chat'); assert.ok(capture.cases[0].transport.rawBody.includes('event: done'));
    for (const observation of capture.cases.slice(1)) {
      assert.equal(observation.transport.httpStatus, 200); assert.deepEqual(observation.result.input, observation.input);
      assert.equal(observation.mechanical.schemaValid, true); assert.equal(observation.mechanical.inputEchoMatches, true);
      assert.equal(observation.matchesExpected, true); assert.equal(observation.selection, undefined);
    }
  } finally { await transport.close(); }
});

test('CLI has fixed workflow files and rejects arbitrary profile/provider/subset/retry arguments', () => {
  for (const command of ['verify', 'freeze', 'prepare']) assert.deepEqual(parseSyntheticArguments([command]), { command, label: undefined });
  assert.deepEqual(parseSyntheticArguments(['capture', 'one-pass']), { command: 'capture', label: 'one-pass' });
  for (const args of [[], ['capture'], ['capture', '../escape'], ['verify', 'config/private.json'], ['--v3', 'verify'],
    ['--provider', 'openai', 'capture', 'label'], ['capture', 'label', '--retry'], ['capture', 'label', '--case', 'Q01'], ['prepare', 'label']]) {
    assert.throws(() => parseSyntheticArguments(args), /Use verify, freeze, prepare, or capture/);
  }
});
