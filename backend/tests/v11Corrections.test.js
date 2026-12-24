import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { scopeReason } from '../src/generation/scopeRequest.js';

const spec = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v11.json')));
const original = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v11-results-v11-agent-review-2026-12-20-1.json')));
const ask = id => spec.cases.find(entry => entry.id === id).question;
const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const point = (chunk, score = 0.6) => ({ id: chunk.pointId, score, payload: chunk });
const section = (evidenceId, text = '') => chunks.find(chunk => chunk.evidenceId === evidenceId && chunk.content.includes(text));
const savedRaw = id => original.cases.find(entry => entry.id === id).result.debug.rankings.map(entry => point(chunks.find(chunk => chunk.pointId === entry.pointId), entry.score));

// The real service with the pinned passages; only the network and search are replaced.
async function respond(t, question, raw, choose = () => ({ status: 'abstained', selections: [] })) {
  const previousKey = process.env.OPENAI_API_KEY, model = 'gpt-4.1-mini-2025-04-14';
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  let input = null;
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    if (JSON.parse(options.body).text.format.schema.properties.verdict) return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'output_text', text: '{"asked":"","evidence":"","verdict":"answered"}' }] }] });
    input = JSON.parse(JSON.parse(options.body).input);
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(choose(input)) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async () => raw,
      queryDocument: async (_vector, _profile, documentId, limit, { pointIds } = {}) => chunks
        .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => point(chunk, 0.5)) } };
  const answers = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', retrievalRuntime: {
    context: async () => ctx, assertReady: async () => {}, withCollectionLock: callback => callback() } });
  const result = await answers.answer(question);
  fetchMock.mock.restore();
  return { result, input };
}

test('L17 is declined before the model because no retrieved passage mentions multipart uploads', async t => {
  const { result, input } = await respond(t, ask('L17'), savedRaw('L17'));
  assert.equal(result.status, 'abstained'); assert.match(result.reason, /multipart uploads/); assert.deepEqual(result.blocks, []); assert.equal(input, null);
});

test('other S3 features the passages never mention are declined too', async t => {
  for (const question of ['How do I create a presigned URL for an S3 object?', 'S3 event notifications stopped arriving. How do I fix them?',
    'What does S3 Storage Lens show me?', 'How do I set up an S3 access point?']) {
    const { result, input } = await respond(t, question, savedRaw('L17'));
    assert.equal(result.status, 'abstained', question); assert.equal(input, null, question);
  }
});

test('a feature that is only background, excluded, quoted or covered by a passage still reaches the model', async t => {
  for (const question of ['How do I enable versioning on an S3 bucket that receives multipart uploads?',
    'We do multipart uploads all day. How do I enable S3 versioning?', 'How do S3 lifecycle rules expire objects? I don\'t need anything about multipart uploads.',
    'The note says "clean up multipart uploads". What is an S3 lifecycle rule?', 'How do I turn on versioning for a bucket with event notifications?',
    'How does S3 select which version to return?', 'We use multipart uploads. When S3 objects have old versions, how do I delete them?']) {
    assert.ok((await respond(t, question, savedRaw('L17'))).input, question);
  }
  const covering = { ...section('S3_LIFECYCLE_EXPIRATION') };
  const { missingSubjectReason } = await import('../src/generation/subjectRequest.js');
  assert.equal(missingSubjectReason(ask('L17'), [{ ...covering, content: 'Permanently removes parts of an incomplete multipart upload.' }]), null);
});

const RESOURCE = name => new RegExp(`resource "${name}"`);
const offeredCode = input => input.evidence.flatMap(entry => entry.passages).filter(passage => passage.kind === 'code').map(passage => passage.text);

test('L10 is not offered an example with the lifecycle rules it ruled out', async t => {
  const { input } = await respond(t, ask('L10'), savedRaw('L10'));
  const code = offeredCode(input);
  assert.ok(code.some(text => RESOURCE('aws_s3_bucket_versioning').test(text)));
  assert.ok(!code.some(text => RESOURCE('aws_s3_bucket_lifecycle_configuration').test(text)));
});

test('an example is dropped only when it was clearly ruled out and another one covers the rest', async t => {
  const raw = savedRaw('L10'), lifecycle = async question => offeredCode((await respond(t, question, raw)).input).some(text => RESOURCE('aws_s3_bucket_lifecycle_configuration').test(text));
  for (const question of ['Terraform for a versioned S3 bucket, without a lifecycle configuration.', 'Show me S3 versioning in Terraform, and leave out the lifecycle rules.'])
    assert.equal(await lifecycle(question), false, question);
  for (const question of ['Show a Terraform lifecycle rule for an S3 bucket, no ACL needed.', 'We have no lifecycle rules yet. What does one look like for an S3 bucket in Terraform?',
    'Terraform for a versioned S3 bucket. The ticket says "no lifecycle rules".', 'Add lifecycle rules to a versioned S3 bucket in Terraform. Not only lifecycle rules, versioning too.',
    'Terraform for a versioned S3 bucket with lifecycle rules, but no website.',
    'We don\'t use lifecycle rules yet. What Terraform adds them to a versioned S3 bucket?', 'Our versioned S3 bucket runs without lifecycle rules. Show Terraform that adds them.']) assert.equal(await lifecycle(question), true, question);
});

test('a complete example requested by resource name is kept even if part of it was ruled out', async t => {
  const question = 'Give me the complete original example for Terraform aws_s3_bucket_lifecycle_configuration. For versioning, I don\'t need any lifecycle rules.';
  const { input } = await respond(t, question, savedRaw('L10'));
  assert.ok(input.serverIncludedPassages.some(passage => RESOURCE('aws_s3_bucket_lifecycle_configuration').test(passage.text)));
});

const NEEDS_COMMAND = /requested command instructions/;

test('L08 reaches the model with the FIPS passage: the command line is where they work, not what they want', async t => {
  const { input } = await respond(t, ask('L08'), savedRaw('L08'));
  assert.ok(input.evidence.flatMap(entry => entry.passages).some(passage => passage.text.includes('use a FIPS endpoint')));
});

test('only a place named inside a condition stops being a command request', async t => {
  for (const question of ['When we use S3 through the AWS CLI, which FIPS standard applies?', 'If I read from S3 on a command line, is the traffic covered by FIPS 140-2?'])
    assert.ok((await respond(t, question, savedRaw('L08'))).input, question);
  for (const question of ['How do I enable S3 versioning from the command line?', 'When I am on the command line, how do I enable S3 versioning?', 'What command enables S3 versioning?',
    'When we hit S3 from the command line, show the command that enables versioning.', 'What is the command line to enable S3 versioning?', 'Enable S3 versioning from the command line.',
    'While using the AWS CLI, what do I type to enable S3 versioning?', 'If I am using the command line, enable versioning on my S3 bucket.',
    'If we work from the command line, can you help me enable S3 versioning?', 'While on the command line I need to enable S3 versioning.', 'When using the CLI, which flags enable S3 versioning?', ask('L15')]) {
    const { result, input } = await respond(t, question, savedRaw('L08'));
    assert.match(result.reason, NEEDS_COMMAND, question); assert.equal(input, null, question);
  }
});

test('L06 passes the first check, as do other named storage classes with failure or zone wording', () => {
  for (const question of [ask('L06'), 'Does S3 Intelligent-Tiering survive a zone failure?', 'Does Glacier Deep Archive survive losing a data center?', 'Is Standard-IA stored in three AZs?',
    'How durable is One Zone-IA?']) assert.equal(scopeReason(question), null, question);
});

test('price, speed and unrelated uses of those words are still refused', () => {
  for (const question of [ask('L14'), ask('L18'), 'Is One Zone-IA cheaper because it uses one Availability Zone?', 'How fast is Standard-IA across Availability Zones?', 'What is One Zone-IA?',
    'Will this glacier survive until 2050?', 'Which storage class is cheapest if I can lose an Availability Zone?', 'Does Standard-IA on EC2 survive a zone failure?']) assert.ok(scopeReason(question), question);
});

const fetched = result => result.debug.answerContext.requestedDocuments.map(entry => [entry.documentId, entry.reason]);
const GUIDE = 'aws-s3-security', PROTECTION = 'aws-s3-data-protection';

test('L05 also gets the security guide, which names the AWS Config rules', async t => {
  const { result, input } = await respond(t, ask('L05'), savedRaw('L05'));
  assert.deepEqual(fetched(result), [[GUIDE, 'named-aws-service']]);
  assert.ok(input.evidence.flatMap(entry => entry.passages).some(passage => passage.text.includes('s3-bucket-public-read-prohibited') && passage.text.includes('s3-bucket-public-write-prohibited')));
  assert.deepEqual(result.debug.rankings.map(entry => entry.pointId), savedRaw('L05').map(entry => entry.id));
  assert.deepEqual(result.debug.omittedPointIds, []);
});

test('L09 also gets the guide that says which version a read returns', async t => {
  const { result, input } = await respond(t, ask('L09'), savedRaw('L09'));
  assert.deepEqual(fetched(result), [[PROTECTION, 'described-version-read']]);
  assert.ok(input.evidence.flatMap(entry => entry.passages).some(passage => passage.text.includes('By default, requests retrieve the most recently written version. You can retrieve older versions')));
  assert.deepEqual(result.debug.omittedPointIds, []);
});

test('the AWS guides are fetched only for a named service or a question about reading versions', async t => {
  const raw = savedRaw('L09'), reasons = async question => fetched((await respond(t, question, raw)).result).map(([, reason]) => reason);
  for (const question of ['Can AWS Trusted Advisor check my S3 buckets?', 'Does CloudTrail help me audit S3 public access?']) assert.deepEqual(await reasons(question), ['named-aws-service'], question);
  for (const question of ['How do I read older object versions from S3?', 'If I download an S3 object, which version is returned?', 'How can my app fetch a previous version of a file from S3?'])
    assert.deepEqual(await reasons(question), ['described-version-read'], question);
  for (const question of ['Where is my aws config file for S3?', 'The note says "use AWS Config". What is an S3 bucket?', 'How do I configure an S3 bucket?', 'How do I get rid of older versions in S3?',
    'Which version of the AWS provider do I get for S3?', 'How do I download S3 objects in older versions of the SDK?', 'What does S3 versioning do?', 'Do I pay for older versions in S3?']) assert.ok(!(await reasons(question)).some(reason => /service|read/.test(reason)), question);
});

test('a named Terraform resource keeps its place ahead of an added guide', async t => {
  const { result } = await respond(t, 'With Terraform aws_s3_bucket_versioning enabled, which version does a request return?', savedRaw('L09'));
  assert.deepEqual(fetched(result)[0], ['terraform-aws-s3-bucket-versioning', 'explicit-resource-name']);
  assert.ok(result.debug.answerContext.addedPointIds.length <= 4);
});

test('an added guide never pushes out the lifecycle passages for old-version cleanup', async t => {
  const { result } = await respond(t, 'Per the AWS data protection guide and AWS Config, how do I delete old versions in S3?', savedRaw('L09'));
  assert.deepEqual(result.debug.answerContext.requestedDocuments.filter(entry => entry.selected).map(entry => entry.reason), ['explicit-aws-document-topic', 'described-old-version-cleanup']);
});
