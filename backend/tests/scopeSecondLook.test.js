import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { SCOPE_REQUEST_PROTOCOL, scopeReason, isFinalScopeRefusal, passesSecondLook } from '../src/generation/scopeRequest.js';

const { cases } = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v11.json')));
const ask = id => cases.find(entry => entry.id === id).question;

test('other services and storage class price or speed are refused before any search', () => {
  assert.equal(SCOPE_REQUEST_PROTOCOL, 'scope-request-1.3.0');
  for (const question of ['Encrypt an RDS database', 'Which storage class is cheapest for data I rarely read?', ask('L14'), ask('L18')]) {
    assert.ok(scopeReason(question), question); assert.equal(isFinalScopeRefusal(question), true, question);
  }
});

test('services outside the documents and storage class advice never get a second look', () => {
  for (const question of ['how do i encrypt an ebs volume with kms', 'terraform for an encrypted sqs queue', 'how do i turn on encryption for EFS',
    'which kms key does secrets manager use by default', 'how do i encrypt a redshift cluster', 'how do i tag an sns topic in terraform', 'how do i expire old cloudwatch logs',
    'how do i encrypt google cloud storage', 'how do i encrypt a bigquery table', 'which storage class should i use for backups', 'is glacier deep archive worth it']) {
    assert.ok(scopeReason(question), question); assert.equal(isFinalScopeRefusal(question), true, question);
  }
  // The documents mention these, so naming one is no reason to refuse.
  for (const question of ['which aws config rules find open permissions', 'can trusted advisor check my permissions', 'do i need an iam user for each person', 'which kms key is used by default'])
    assert.equal(isFinalScopeRefusal(question), false, question);
});

test('other wording the first check does not know can get a second look', () => {
  for (const question of ['someone deleted a file by mistake, can we get it back', 'What is the weather today?']) {
    assert.ok(scopeReason(question), question); assert.equal(isFinalScopeRefusal(question), false, question);
  }
});

test('a second look needs a close enough best passage', () => {
  assert.equal(passesSecondLook([{ score: 0.6 }, { score: 0.1 }]), true);
  for (const points of [[{ score: 0.5999 }], [], [{ score: NaN }], [{}]]) assert.equal(passesSecondLook(points), false);
});

const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const recovery = chunks.find(chunk => chunk.evidenceId === 'AWS_S3_VERSIONING_RECOVERY');
const RECOVER = 'someone deleted a file by mistake, can we get it back';

// The real service with the pinned passages; only the network and search are replaced.
async function service(t, { score, ready = true }) {
  const previousKey = process.env.OPENAI_API_KEY, model = 'gpt-4.1-mini-2025-04-14';
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const calls = { opened: 0, searches: 0, fetches: 0, model: 0 };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    if (JSON.parse(options.body).text.format.schema.properties.verdict) return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'output_text', text: '{"asked":"","evidence":"","verdict":"answered"}' }] }] });
    calls.model++;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify({ status: 'answered', selections: ['C1.P2'] }) }] }] });
  });
  const raw = [{ id: recovery.pointId, score, payload: recovery }];
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async () => { calls.searches++; return raw; }, queryDocument: async () => { calls.fetches++; return []; } } };
  const answers = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', retrievalRuntime: {
    context: async () => { calls.opened++; return ctx; }, assertReady: async () => { if (!ready) throw new Error('Not ready.'); }, withCollectionLock: callback => callback() } });
  return { answers, calls };
}

test('a question the word list does not know is answered when a passage matches well', async t => {
  const { answers, calls } = await service(t, { score: 0.61 });
  const result = await answers.answer(RECOVER);
  assert.equal(result.status, 'answered'); assert.match(result.answer, /delete marker/); assert.equal(calls.model, 1);
});

test('the same question is refused without sources when no passage matches well', async t => {
  const { answers, calls } = await service(t, { score: 0.59 });
  const result = await answers.answer(RECOVER);
  assert.equal(result.status, 'abstained'); assert.match(result.reason, /Please ask about/); assert.deepEqual(result.sources, []);
  assert.deepEqual(calls, { opened: 1, searches: 1, fetches: 0, model: 0 });
});

test('other services and storage class prices never open the index', async t => {
  const { answers, calls } = await service(t, { score: 0.9 });
  for (const question of ['Encrypt an RDS database', 'Which storage class is cheapest for data I rarely read?']) assert.equal((await answers.answer(question)).status, 'abstained', question);
  assert.deepEqual(calls, { opened: 0, searches: 0, fetches: 0, model: 0 });
});

test('a question that passes the word list ignores the score', async t => {
  const { answers, calls } = await service(t, { score: 0.4 });
  assert.equal((await answers.answer('What happens when I delete an object in a versioned S3 bucket?')).status, 'answered'); assert.equal(calls.model, 1);
});

test('a second look needs a ready index', async t => {
  const { answers } = await service(t, { score: 0.9, ready: false });
  await assert.rejects(answers.answer(RECOVER), /Not ready/);
});
