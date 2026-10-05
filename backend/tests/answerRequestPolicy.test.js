import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { once } from 'node:events';
import Ajv from 'ajv/dist/2020.js';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { COMMAND_REQUEST_PROTOCOL } from '../src/generation/commandRequest.js';
import { OBSERVATION_REQUEST_PROTOCOL } from '../src/generation/observationRequest.js';
import { passageChoices } from '../src/generation/compact.js';
import { createApp } from '../src/server/app.js';
import { readSse } from '../../frontend/src/sse.js';

const original = JSON.parse(await readFile(resolve(root, 'docs/synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json'), 'utf8'));
const q14 = original.cases.find(entry => entry.id === 'Q14-live-access-and-key');
const q12 = original.cases.find(entry => entry.id === 'Q12-version-recovery-read-cost');
const baseline = await loadBaseline();
const { countTokens } = await loadTokenCounter();
const chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  const markdown = await readFile(resolve(root, document.localPath), 'utf8');
  chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const recovery = chunks.find(chunk => chunk.pointId === q12.result.sources[0].pointId);
assert.ok(recovery);
const validate = new Ajv({ strict: true }).compile(JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'), 'utf8')));
const model = 'gpt-4.1-mini-2025-04-14';
const nativeFetch = globalThis.fetch;

async function fixture(t, { readinessError, cancelDuringValidation } = {}) {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const calls = { order: [], locked: 0, releases: 0, embeddings: 0, queries: 0, provider: 0, generations: 0, inspections: 0 };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!String(url).startsWith('https://api.openai.com/')) return nativeFetch(url, options);
    calls.provider++;
    options?.signal?.throwIfAborted();
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    assert.ok(String(url).endsWith('/responses'));
    calls.generations++;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 500, output_tokens: 20 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify({ status: 'answered', selections: ['C1.P1'] }) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: q12.result.debug.datasetId, embeddingConfigId: q12.result.debug.embeddingConfigId },
    provider: { async embedQuery(_question, { signal }) { calls.embeddings++; signal?.throwIfAborted(); return [1]; } },
    store: { async query(_vector, profile, topK, { signal }) {
      calls.queries++; signal?.throwIfAborted(); assert.equal(profile, q12.result.debug.embeddingConfigId); assert.equal(topK, 5);
      return [{ id: recovery.pointId, score: 0.75, payload: recovery }];
    }, async queryDocument(_vector, _profile, documentId) {
      return chunks.filter(chunk => chunk.documentId === documentId).slice(0, 3).map(chunk => ({ id: chunk.pointId, score: 0.5, payload: chunk }));
    } } };
  const runtime = {
    async context() { calls.order.push('context'); return ctx; },
    async assertReady() {
      calls.order.push('validated');
      if (readinessError?.active) throw new Error('Synthetic collection is not ready.');
      if (cancelDuringValidation?.active) { cancelDuringValidation.active = false; cancelDuringValidation.controller.abort(); }
    },
    async withCollectionLock(callback) {
      calls.locked++; calls.order.push('lock');
      try { return await callback(); } finally { calls.releases++; calls.order.push('release'); }
    },
  };
  const service = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', retrievalRuntime: runtime,
    inspectGeneration: async () => { calls.inspections++; } });
  return { service, calls };
}

test('actual-observation abstention validates the ready corpus first and never embeds, queries, generates or streams code', async t => {
  const { service, calls } = await fixture(t);
  const events = [];
  const result = await service.answer(q14.input.question, { emit: async (event, data) => events.push({ event, data }) });
  assert.deepEqual(calls.order, ['lock', 'context', 'validated', 'release']);
  assert.equal(result.status, 'abstained'); assert.deepEqual(result.blocks, []); assert.deepEqual(result.sources, []);
  assert.equal(result.requestPolicy.protocol, OBSERVATION_REQUEST_PROTOCOL);
  assert.equal(result.requestPolicy.code, 'ACTUAL_OBSERVATIONS_UNAVAILABLE');
  assert.equal(result.debug, undefined, 'No incomplete retrieval debug object can reach the UI');
  assert.equal(result.usage, undefined); assert.equal(result.cache, undefined);
  assert.ok(validate({ status: result.status, reason: result.reason, blocks: result.blocks }));
  assert.equal(calls.embeddings + calls.queries + calls.provider + calls.inspections, 0);
  assert.deepEqual(events.map(entry => entry.event), ['status', 'done']);
  assert.deepEqual(events.at(-1).data, result);
});

test('explicit unsupported provider coverage keeps precedence over the actual-observation policy', async t => {
  const { service, calls } = await fixture(t);
  const result = await service.answer(`Using AWS provider 6.64.0, ${q14.input.question}`);
  assert.equal(result.status, 'abstained'); assert.match(result.reason, /outside the validated corpus coverage/);
  assert.equal(result.requestPolicy, undefined);
  assert.deepEqual(calls.order, ['lock', 'context', 'validated', 'release']);
  assert.equal(calls.embeddings + calls.queries + calls.provider, 0);
});

test('actual-state questions cannot hide collection-readiness errors and the service recovers after failure', async t => {
  const readinessError = { active: true };
  const { service, calls } = await fixture(t, { readinessError });
  const events = [];
  await assert.rejects(service.answer(q14.input.question, { emit: async event => events.push(event) }), /not ready/);
  assert.deepEqual(events, ['status']); assert.equal(calls.locked, calls.releases);
  readinessError.active = false;
  assert.equal((await service.answer(q14.input.question)).status, 'abstained');
  assert.equal(calls.provider, 0); assert.equal(calls.locked, calls.releases);
});

test('cancellation around validation releases the lock without an answer and does not leave the service busy', async t => {
  const controller = new AbortController();
  const { service, calls } = await fixture(t, { cancelDuringValidation: { active: true, controller } });
  const events = [];
  await assert.rejects(service.answer(q14.input.question, { signal: controller.signal, emit: async event => events.push(event) }), { name: 'AbortError' });
  assert.deepEqual(events, ['status']); assert.equal(calls.locked, calls.releases);
  assert.equal(calls.provider, 0);
  assert.equal((await service.answer(q14.input.question)).status, 'abstained');
  const earlierCalls = calls.locked;
  await assert.rejects(service.answer(q14.input.question, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls.locked, earlierCalls, 'Pre-aborted requests do not enter the collection operation');
});

test('ordinary documentation still generates and caches complete passages; actual-state requests never reuse that path', async t => {
  const { service, calls } = await fixture(t);
  const question = 'Explain ordinary object deletion in S3 versioning using the documentation.';
  const fresh = await service.answer(question);
  assert.equal(fresh.status, 'answered'); assert.equal(fresh.cache.hit, false);
  assert.equal(fresh.debug.commandRequestProtocol, COMMAND_REQUEST_PROTOCOL);
  assert.equal(fresh.debug.observationRequestProtocol, OBSERVATION_REQUEST_PROTOCOL);
  assert.ok(fresh.blocks[0].text.endsWith(fresh.blocks[0].citations[0].quote));
  assert.equal(fresh.blocks[0].citations[0].quote, passageChoices([{ ...recovery, sourceId: 'C1' }])[0].text);
  const repeated = await service.answer(question);
  assert.equal(repeated.cache.hit, true); assert.equal(repeated.answer, fresh.answer);
  assert.equal(calls.generations, 1); assert.equal(calls.embeddings, 1); assert.equal(calls.queries, 1);
  const providerCalls = calls.provider;
  for (let i = 0; i < 2; i++) assert.equal((await service.answer(q14.input.question)).status, 'abstained');
  assert.equal(calls.provider, providerCalls); assert.equal(calls.generations, 1); assert.equal(calls.embeddings, 1);
});

test('real service policy produces terminal buffered HTTP SSE and HTTP cannot inject a runtime', async t => {
  const { service, calls } = await fixture(t);
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/api/chat`;
  const invalid = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q14.input.question, retrievalRuntime: {} }) });
  assert.equal(invalid.status, 400);
  const response = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q14.input) });
  assert.equal(response.status, 200);
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  assert.deepEqual(events.map(frame => frame.event), ['status', 'done']);
  const done = events.at(-1).data;
  assert.equal(done.status, 'abstained'); assert.equal(done.requestPolicy.protocol, OBSERVATION_REQUEST_PROTOCOL);
  assert.deepEqual(done.blocks, []); assert.deepEqual(done.sources, []); assert.equal(done.usage, undefined);
  assert.equal(calls.provider, 0);
});
