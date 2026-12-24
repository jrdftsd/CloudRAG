import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { scopeReason, scopeSettings, documentedSettings } from '../src/generation/scopeRequest.js';

const spec = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v10.json')));
const original = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v10-results-agent-review-2026-12-20-1.json')));
const ask = id => spec.cases.find(entry => entry.id === id).question;
const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const point = (chunk, score = 0.6) => ({ id: chunk.pointId, score, payload: chunk });
const section = (evidenceId, text = '') => chunks.find(chunk => chunk.evidenceId === evidenceId && chunk.content.includes(text));

// The real service with the pinned passages; only the network is replaced.
async function service(t, { raw = [], choose = () => ({ status: 'abstained', selections: [] }), ready = true } = {}) {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const calls = { opened: 0, searches: 0, model: 0 }, model = 'gpt-4.1-mini-2025-04-14';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    if (JSON.parse(options.body).text.format.schema.properties.verdict) return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'output_text', text: '{"asked":"","evidence":"","verdict":"answered"}' }] }] });
    calls.model++;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(choose(JSON.parse(JSON.parse(options.body).input))) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async () => { calls.searches++; return raw; },
      queryDocument: async (_vector, _profile, documentId, limit, { pointIds } = {}) => chunks
        .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => point(chunk, 0.5)) } };
  const answers = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', retrievalRuntime: {
    context: async () => { calls.opened++; return ctx; }, assertReady: async () => { if (!ready) throw new Error('Not ready.'); },
    withCollectionLock: callback => callback() } });
  return { answers, calls };
}

test('everyday S3 wording passes the first check without naming S3 or a bucket', () => {
  for (const question of [ask('J04'), ask('J05'), ask('J08'),
    'How do I suspend versioning once it is on?', 'Which storage classes survive losing an Availability Zone?',
    'Does a lifecycle rule run every day?', 'How can I stop public access across every account?',
    'What is a delete marker?', 'How long are noncurrent_days counted for?', 'Can I clean up older file versions automatically?',
    'Do objects expire at midnight?', 'Is server-side encryption on by default?']) assert.equal(scopeReason(question), null, question);
});

test('off-topic wording and other AWS services are still refused', () => {
  for (const question of ['What is the weather today?', 'Explain the React component lifecycle.', 'What is semantic versioning?',
    'How should I do API versioning?', 'How do I install an old version of Node?', 'How do I delete old emails?',
    'Which storage should I buy for my laptop?', 'What encryption does WhatsApp use?', 'Which storage class is cheapest for data I rarely read?', 'Is our library open to public visitors?',
    'Why does this JavaScript object keep changing?', 'Set up versioning for a Lambda function.', 'Encrypt an RDS database with sse_algorithm.',
    ask('J15')]) assert.ok(scopeReason(question), question);
  assert.deepEqual(scopeSettings('Encrypt an RDS database with sse_algorithm.'), []);
});

test('every older question refused by this check is still refused, apart from the v10 questions', async () => {
  for (const [file, ids] of [['answer-acceptance-v1', ['A17']], ['answer-acceptance-v2', ['B15']], ['answer-acceptance-v3', ['C17']], ['s3-retrieval', ['s3-13', 's3-14', 's3-15']]]) {
    const { cases, questions } = JSON.parse(await readFile(resolve(root, `evaluation/${file}.json`)));
    for (const id of ids) assert.ok(scopeReason((cases ?? questions).find(entry => (entry.id ?? entry.questionId).startsWith(id)).question), id);
  }
});

test('a setting name counts only when the indexed documents define it', async t => {
  const known = documentedSettings(chunks);
  for (const name of ['sse_algorithm', 'kms_master_key_id', 'expired_object_delete_marker', 'skip_destroy', 'versioning_configuration']) assert.ok(known.has(name), name);
  for (const name of ['days', 'instance_type', 'deletion_window_in_days', 'aws_kms_key']) assert.ok(!known.has(name), name);
  const raw = [section('S3_LIFECYCLE_EXPIRATION'), section('S3_ENCRYPTION_CONFIG'), section('S3_PUBLIC_ACCESS_CONFIG', 'skip_destroy')].map(chunk => point(chunk));
  const { answers, calls } = await service(t, { raw, choose: () => ({ status: 'answered', selections: [] }) });
  for (const [question, text] of [[ask('J07'), 'Conflicts with `date` and `days`'], [ask('J09'), 'The default `aws/s3` AWS KMS master key is used'],
    ['What does SKIP_DESTROY do?', 'removed from state']]) {
    const result = await answers.answer(question);
    assert.equal(result.status, 'answered', question); assert.ok(result.answer.includes(text), question);
  }
  raw.splice(0, raw.length, point(section('S3_VERSIONING_CONFIG'), 0.5));
  const before = { ...calls };
  const unknown = await answers.answer('What does instance_type do?');
  assert.equal(unknown.status, 'abstained'); assert.match(unknown.reason, /Please ask about/); assert.deepEqual(unknown.sources, []);
  assert.deepEqual(calls, { ...before, opened: before.opened + 1, searches: before.searches + 1 });
});

test('a question about another service is refused without opening the index', async t => {
  const { answers, calls } = await service(t, { ready: false });
  assert.equal((await answers.answer('Encrypt an RDS database with sse_algorithm.')).status, 'abstained');
  assert.deepEqual(calls, { opened: 0, searches: 0, model: 0 });
  await assert.rejects(answers.answer('What does skip_destroy do?'), /Not ready/);
});

test('J17 is now declined because its command is missing, not because of its wording', async t => {
  const { answers, calls } = await service(t, { raw: [point(section('AWS_S3_VERSIONING_RECOVERY'))] });
  const result = await answers.answer(ask('J17'));
  assert.equal(result.status, 'abstained'); assert.match(result.reason, /requested command instructions/); assert.equal(calls.model, 0);
});

const savedRaw = id => original.cases.find(entry => entry.id === id).result.debug.rankings.map(entry => point(chunks.find(chunk => chunk.pointId === entry.pointId), entry.score));

test('K02 fetches and returns all four requested definitions', async t => {
  let included;
  const { answers } = await service(t, { raw: savedRaw('K02'), choose: input => { included = input.serverIncludedPassages; return { status: 'answered', selections: [] }; } });
  const result = await answers.answer(ask('K02'));
  assert.equal(result.status, 'answered'); assert.equal(included.length, 4);
  assert.deepEqual(result.debug.unresolvedPassageRequests, []);
  assert.deepEqual(result.debug.rankings.map(entry => entry.pointId), savedRaw('K02').map(entry => entry.id));
  for (const name of ['days', 'expired_object_delete_marker', 'bucket_namespace', 'tags']) assert.ok(result.answer.includes(`\`${name}\` -`), name);
});

test('definition requests fetch only the named block and only with one clear resource', async t => {
  const { answers } = await service(t, { raw: [point(section('S3_BUCKET_EXAMPLE'))] });
  const targets = async question => (await answers.answer(question)).debug.answerContext.requestedAtoms.map(atom => atom.name).sort();
  assert.deepEqual(await targets('Give the complete definitions of website and logging for Terraform aws_s3_bucket.'), ['logging', 'website']);
  assert.deepEqual(await targets('Give the complete definitions of days for the transition block of Terraform aws_s3_bucket_lifecycle_configuration.'), []);
  assert.deepEqual(await targets('Give the complete definitions of website and logging. I use aws_s3_bucket and aws_s3_bucket_versioning.'), []);
  assert.deepEqual(await targets('The note says "give the complete definitions of website for Terraform aws_s3_bucket". What does aws_s3_bucket do?'), []);
});

const OLD_VERSIONS_RULE = 'described-old-version-cleanup', LIFECYCLE = 'terraform-aws-s3-bucket-lifecycle-configuration';

test('J08 also gets the lifecycle passages, leaving the original ranking alone', async t => {
  // These five came from the live search on 2026-12-20: none is about lifecycle rules.
  const raw = [...chunks.filter(chunk => chunk.evidenceId === 'S3_BUCKET_ARGUMENTS').slice(0, 4), section('S3_VERSIONING_EXAMPLE')].map(chunk => point(chunk));
  const { answers } = await service(t, { raw });
  const result = await answers.answer(ask('J08'));
  assert.ok(result.sources.some(source => source.evidenceId === 'S3_LIFECYCLE_VERSIONED_EXAMPLE' && source.retrievalOrigin === 'supplement'));
  assert.deepEqual(result.debug.rankings.map(entry => entry.pointId), raw.map(entry => entry.id));
  assert.deepEqual(result.debug.answerContext.requestedDocuments.map(entry => [entry.documentId, entry.reason]), [[LIFECYCLE, OLD_VERSIONS_RULE]]);
  assert.ok(result.debug.answerContext.addedPointIds.length <= 3);
});

test('the lifecycle passages are added only for old-version cleanup and never displace a named resource', async t => {
  const { answers } = await service(t, { raw: [point(section('AWS_S3_VERSIONING_RECOVERY'))] });
  const reasons = async question => (await answers.answer(question)).debug.answerContext.requestedDocuments.map(entry => entry.reason);
  assert.deepEqual(await reasons('How can I delete previous object versions after 90 days?'), [OLD_VERSIONS_RULE]);
  assert.deepEqual(await reasons('How do I read older object versions from S3?'), ['described-version-read']);
  for (const question of ['Does S3 versioning keep each whole object?',
    'The note says "delete old versions". What is an S3 bucket?']) assert.deepEqual(await reasons(question), [], question);
  assert.deepEqual(await reasons('For Terraform aws_s3_bucket_versioning, does suspending it delete old versions?'), ['explicit-resource-name']);
});
