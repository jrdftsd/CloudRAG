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
import { AnswerCache } from '../src/generation/answerCache.js';
import { COMMAND_REQUEST_PROTOCOL } from '../src/generation/commandRequest.js';
import { OBSERVATION_REQUEST_PROTOCOL } from '../src/generation/observationRequest.js';
import { passageChoices } from '../src/generation/compact.js';
import { createApp } from '../src/server/app.js';
import { readSse } from '../../frontend/src/sse.js';

const original = JSON.parse(await readFile(resolve(root, 'docs/synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json'), 'utf8'));
const q14 = original.cases.find(entry => entry.id === 'Q14-live-access-and-key');
const q12 = original.cases.find(entry => entry.id === 'Q12-version-recovery-read-cost');
const originalV4 = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v4-results-agent-review-2026-10-05-1.json'), 'utf8'));
const d16 = originalV4.cases.find(entry => entry.id === 'D16-positive-cleanup-after-excluded-access-check');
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

async function fixture(t, { readinessError, cancelDuringValidation, rawPoints, selectorValue } = {}) {
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const calls = { order: [], locked: 0, releases: 0, embeddings: 0, queries: 0, documentQueries: 0, provider: 0, generations: 0, inspections: 0, cacheGets: 0, cacheSets: 0 };
  const cacheGet = AnswerCache.prototype.get;
  const cacheSet = AnswerCache.prototype.set;
  t.mock.method(AnswerCache.prototype, 'get', function (...args) { calls.cacheGets++; return cacheGet.apply(this, args); });
  t.mock.method(AnswerCache.prototype, 'set', function (...args) { calls.cacheSets++; return cacheSet.apply(this, args); });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!String(url).startsWith('https://api.openai.com/')) return nativeFetch(url, options);
    calls.provider++;
    options?.signal?.throwIfAborted();
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    assert.ok(String(url).endsWith('/responses'));
    if (JSON.parse(options.body).text.format.schema.properties.verdict) return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'output_text', text: '{"asked":"","evidence":"","verdict":"answered"}' }] }] });
    calls.generations++;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 500, output_tokens: 20 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(selectorValue ? selectorValue(JSON.parse(options.body)) : { status: 'answered', selections: ['C1.P1'] }) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: q12.result.debug.datasetId, embeddingConfigId: q12.result.debug.embeddingConfigId },
    provider: { async embedQuery(_question, { signal }) { calls.embeddings++; signal?.throwIfAborted(); return [1]; } },
    store: { async query(_vector, profile, topK, { signal }) {
      calls.queries++; signal?.throwIfAborted(); assert.equal(profile, q12.result.debug.embeddingConfigId); assert.equal(topK, 5);
      return rawPoints ?? [{ id: recovery.pointId, score: 0.75, payload: recovery }];
    }, async queryDocument(_vector, _profile, documentId, limit = 3, { pointIds, signal } = {}) {
      calls.documentQueries++;
      signal?.throwIfAborted();
      return chunks.filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => ({ id: chunk.pointId, score: 0.5, payload: chunk }));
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

const originalV9 = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v9-results-agent-review-2026-10-19-1.json')));
const v9Case = prefix => originalV9.cases.find(entry => entry.id.startsWith(prefix));

test('I13 owned read verification precedes cache and every downstream call, retaining ready/provider/cancellation precedence', async t => {
  const entry = v9Case('I13-'), { service, calls } = await fixture(t);
  for (let n = 0; n < 2; n++) {
    const events = [], result = await service.answer(entry.question, { emit: async (event, data) => events.push({ event, data }) });
    assert.equal(result.status, 'abstained'); assert.deepEqual(result.blocks, []); assert.deepEqual(result.sources, []);
    assert.equal(result.requestPolicy.protocol, OBSERVATION_REQUEST_PROTOCOL);
    assert.equal(result.requestPolicy.code, 'ACTUAL_OBSERVATIONS_UNAVAILABLE');
    for (const key of ['debug', 'cache', 'usage']) assert.equal(result[key], undefined);
    assert.deepEqual(events.map(x => x.event), ['status', 'done']);
  }
  for (const key of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[key], 0, key);
  const unsupported = await service.answer('Using AWS provider 6.67.0, ' + entry.question);
  assert.match(unsupported.reason, /outside the validated corpus coverage/); assert.equal(unsupported.requestPolicy, undefined);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(service.answer(entry.question, { signal: controller.signal }), { name: 'AbortError' });
});

test('I17 incidental terraform apply cannot satisfy an explicitly requested import subcommand', async t => {
  const entry = v9Case('I17-');
  const { service, calls } = await fixture(t, { rawPoints: entry.result.debug.rankings.map(point => ({ id: point.pointId, score: point.score, payload: chunks.find(chunk => chunk.pointId === point.pointId) })) });
  const result = await service.answer(entry.question);
  assert.equal(result.status, 'abstained'); assert.match(result.reason, /requested command instructions/);
  assert.deepEqual(result.blocks, []); assert.ok(result.sources.some(source => source.content.includes('terraform apply')));
  assert.equal(result.debug.commandRequestProtocol, COMMAND_REQUEST_PROTOCOL);
  assert.equal(calls.embeddings, 1); assert.equal(calls.queries, 1); assert.equal(calls.generations, 0); assert.equal(calls.inspections, 0);
  assert.equal(result.usage, undefined);
});

test('I01 strict SSE release rejects the old invalid selector draft after context and quotation correction', async t => {
  const entry = v9Case('I01-');
  const { service } = await fixture(t, {
    rawPoints: entry.result.debug.rankings.map(point => ({ id: point.pointId, score: point.score, payload: chunks.find(chunk => chunk.pointId === point.pointId) })),
    selectorValue: () => entry.selection,
  });
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const response = await nativeFetch(`http://127.0.0.1:${server.address().port}/api/chat`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: entry.question }) });
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  const result = events.at(-1).data;
  assert.equal(result.status, 'abstained'); assert.equal(result.reason, 'The response failed the answer contract.');
  assert.deepEqual(result.blocks, []); assert.equal(events.some(frame => frame.event === 'delta'), false);
  assert.equal(result.debug.serverIncludedPassageIds.length, 3);
  assert.ok(result.sources.some(source => source.evidenceId === 'S3_BUCKET_EXAMPLE'));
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


test('original D16 repeats abstain after ready validation without any cache, embedding, query or provider operation', async t => {
  const { service, calls } = await fixture(t);
  for (let attempt = 0; attempt < 2; attempt++) {
    const events = [];
    const result = await service.answer(d16.question, { emit: async (event, data) => events.push({ event, data }) });
    assert.equal(result.status, 'abstained');
    assert.match(result.reason, /cannot verify actual deployed state/);
    assert.deepEqual(result.requestPolicy, { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' });
    assert.deepEqual(result.blocks, []); assert.deepEqual(result.sources, []);
    assert.equal(result.cache, undefined); assert.equal(result.usage, undefined); assert.equal(result.debug, undefined);
    assert.ok(validate({ status: result.status, reason: result.reason, blocks: result.blocks }));
    assert.deepEqual(events.map(entry => entry.event), ['status', 'done']);
    assert.deepEqual(events.at(-1).data, result);
  }
  assert.deepEqual(calls.order, ['lock', 'context', 'validated', 'release', 'lock', 'context', 'validated', 'release']);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('Instead source conditions keep the normal cache path while D16 cannot consult a primed documentation cache', async t => {
  const { service, calls } = await fixture(t);
  const question = 'Do not verify whether my S3 bucket archive-store-205 is public. Instead, confirm which documented S3 conditions allow my bucket to accept uploads.';
  const fresh = await service.answer(question);
  assert.equal(fresh.status, 'answered'); assert.equal(fresh.cache.hit, false);
  assert.equal(fresh.requestPolicy, undefined);
  assert.equal(fresh.debug.observationRequestProtocol, OBSERVATION_REQUEST_PROTOCOL);
  const repeated = await service.answer(question);
  assert.equal(repeated.cache.hit, true); assert.equal(repeated.answer, fresh.answer);
  assert.equal(calls.cacheGets, 2); assert.equal(calls.cacheSets, 1);
  assert.equal(calls.embeddings, 1); assert.equal(calls.queries, 1); assert.equal(calls.generations, 1);
  const beforePolicy = { ...calls, order: [...calls.order] };
  const result = await service.answer(d16.question);
  assert.equal(result.status, 'abstained'); assert.equal(result.requestPolicy.code, 'ACTUAL_OBSERVATIONS_UNAVAILABLE');
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], beforePolicy[name], name);
});

test('D16 preserves ready-corpus and provider precedence and recovery before the new request head can return', async t => {
  const readinessError = { active: true };
  const { service, calls } = await fixture(t, { readinessError });
  await assert.rejects(service.answer(d16.question), /not ready/);
  assert.equal(calls.locked, calls.releases);
  readinessError.active = false;
  const unsupported = await service.answer('Using AWS provider 6.64.0, ' + d16.question);
  assert.equal(unsupported.status, 'abstained'); assert.match(unsupported.reason, /outside the validated corpus coverage/);
  assert.equal(unsupported.requestPolicy, undefined);
  const fixed = await service.answer(d16.question);
  assert.equal(fixed.requestPolicy.protocol, OBSERVATION_REQUEST_PROTOCOL);
  assert.deepEqual(calls.order, ['lock', 'context', 'validated', 'release', 'lock', 'context', 'validated', 'release', 'lock', 'context', 'validated', 'release']);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('the original D16 question returns only progress and terminal policy abstention over real HTTP SSE', async t => {
  const { service, calls } = await fixture(t);
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/chat';
  const response = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: d16.question }) });
  assert.equal(response.status, 200);
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  assert.deepEqual(events.map(frame => frame.event), ['status', 'done']);
  const done = events.at(-1).data;
  assert.equal(done.status, 'abstained'); assert.equal(done.requestPolicy.protocol, OBSERVATION_REQUEST_PROTOCOL);
  assert.deepEqual(done.blocks, []); assert.deepEqual(done.sources, []);
  assert.equal(done.usage, undefined); assert.equal(done.cache, undefined); assert.equal(done.debug, undefined);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

const originalV6 = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v6-results-agent-review-2026-10-08-1.json'), 'utf8'));
const f17 = originalV6.cases.find(entry => entry.id.startsWith('F17-'));

test('F17 whole-task policy bypasses a primed cache and every inference operation after readiness', async t => {
  const { service, calls } = await fixture(t);
  await service.answer('Explain ordinary object deletion in S3 versioning using the documentation.');
  const before = { ...calls };
  const events = [];
  const result = await service.answer(f17.question, { emit: async (event, data) => events.push({ event, data }) });
  assert.equal(result.status, 'abstained');
  assert.deepEqual(result.requestPolicy, { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' });
  assert.deepEqual(result.blocks, []); assert.deepEqual(result.sources, []);
  assert.equal(result.usage, undefined); assert.equal(result.debug, undefined); assert.equal(result.cache, undefined);
  assert.deepEqual(events.map(entry => entry.event), ['status', 'done']);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], before[name], name);
  const control = 'Do not confirm whether my S3 bucket prevents another AWS account from reading its objects. Explain ordinary S3 versioning recovery from the documentation.';
  const eligible = await service.answer(control);
  assert.equal(eligible.status, 'answered'); assert.equal(eligible.requestPolicy, undefined);
  assert.equal(calls.generations, before.generations + 1);
});

test('F17 preserves provider/readiness/cancellation precedence and releases the service for the next request', async t => {
  const readinessError = { active: true }, controller = new AbortController();
  const cancellation = { active: false, controller };
  const { service, calls } = await fixture(t, { readinessError, cancelDuringValidation: cancellation });
  await assert.rejects(service.answer(f17.question), /not ready/);
  readinessError.active = false;
  const unsupported = await service.answer('Using AWS provider 6.71.0, ' + f17.question);
  assert.match(unsupported.reason, /outside the validated corpus coverage/); assert.equal(unsupported.requestPolicy, undefined);
  cancellation.active = true;
  await assert.rejects(service.answer(f17.question, { signal: controller.signal }), { name: 'AbortError' });
  const recovered = await service.answer(f17.question);
  assert.equal(recovered.requestPolicy.code, 'ACTUAL_OBSERVATIONS_UNAVAILABLE');
  assert.equal(calls.locked, calls.releases);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('F17 emits only progress and empty terminal policy abstention over HTTP, rejecting profile injection', async t => {
  const { service, calls } = await fixture(t);
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = `http://127.0.0.1:${server.address().port}/api/chat`;
  const invalid = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: f17.question, generationConfigPath: 'arbitrary' }) });
  assert.equal(invalid.status, 400);
  const response = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: f17.question }) });
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  assert.deepEqual(events.map(frame => frame.event), ['status', 'done']);
  const done = events.at(-1).data;
  assert.deepEqual(done.requestPolicy, { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' });
  assert.deepEqual(done.blocks, []); assert.deepEqual(done.sources, []); assert.equal(done.usage, undefined);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('fully reserved F04 still requires a model answerability decision and releases only six grounded atoms', async t => {
  const f04 = originalV6.cases.find(entry => entry.id.startsWith('F04-'));
  let status = 'answered';
  const { service, calls } = await fixture(t, {
    rawPoints: f04.result.debug.rankings.map(point => ({ id: point.pointId, score: point.score, payload: chunks.find(chunk => chunk.pointId === point.pointId) })),
    selectorValue: body => {
      assert.deepEqual(body.text.format.schema.required, ['status']);
      const data = JSON.parse(body.input);
      assert.equal(data.selectionLimit, 0); assert.equal(data.serverIncludedPassages.length, 6);
      return { status };
    },
  });
  const events = [];
  const result = await service.answer(f04.question, { emit: async (event, data) => events.push({ event, data }) });
  assert.equal(result.status, 'answered'); assert.equal(result.blocks.length, 6);
  assert.equal(result.debug.serverIncludedPassageIds.length, 6);
  assert.equal(result.debug.rankings.length, 5);
  assert.ok(result.blocks.some(block => block.citations[0].quote.includes('Any authenticated AWS user')));
  const code = result.blocks.find(block => block.text.startsWith('```'));
  assert.ok(code.text.includes('aws_s3_bucket_public_access_block'));
  assert.equal(code.text, code.citations[0].quote);
  assert.equal(events.filter(entry => entry.event === 'delta').length, 6);
  assert.ok(validate({ status: result.status, reason: result.reason, blocks: result.blocks }));
  assert.equal(calls.generations, 1);
  status = 'abstained';
  const rejected = await service.answer(f04.question + ' Explain the documentation only.');
  assert.equal(rejected.status, 'abstained'); assert.deepEqual(rejected.blocks, []);
  assert.equal(calls.generations, 2, 'Server coverage cannot promote a model abstention');
});

const originalV7 = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v7-results-agent-review-2026-10-10-1.json'), 'utf8'));
const g17 = originalV7.cases.find(entry => entry.id.startsWith('G17-'));

test('G17 validates readiness/provider coverage before whole-task abstention with zero downstream operations, even with a primed cache', async t => {
  const { service, calls } = await fixture(t);
  await service.answer('Explain ordinary object deletion in S3 versioning using the documentation.');
  const before = { ...calls };
  for (let attempt = 0; attempt < 2; attempt++) {
    const events = [];
    const result = await service.answer(g17.question, { emit: async (event, data) => events.push({ event, data }) });
    assert.equal(result.status, 'abstained');
    assert.deepEqual(result.requestPolicy, { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' });
    assert.deepEqual(result.blocks, []); assert.deepEqual(result.sources, []);
    assert.equal(result.usage, undefined); assert.equal(result.debug, undefined); assert.equal(result.cache, undefined);
    assert.deepEqual(events.map(entry => entry.event), ['status', 'done']);
    assert.deepEqual(calls.order.slice(-4), ['lock', 'context', 'validated', 'release']);
  }
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], before[name], name);
  const unsupported = await service.answer('Using AWS provider 6.72.0, ' + g17.question);
  assert.match(unsupported.reason, /outside the validated corpus coverage/); assert.equal(unsupported.requestPolicy, undefined);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], before[name], name);
});

test('G17 readiness failure and cancellation retain precedence and release lock/busy state', async t => {
  const readinessError = { active: true }, controller = new AbortController();
  const cancellation = { active: false, controller };
  const { service, calls } = await fixture(t, { readinessError, cancelDuringValidation: cancellation });
  await assert.rejects(service.answer(g17.question), /not ready/);
  readinessError.active = false; cancellation.active = true;
  await assert.rejects(service.answer(g17.question, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal((await service.answer(g17.question)).requestPolicy.code, 'ACTUAL_OBSERVATIONS_UNAVAILABLE');
  assert.equal(calls.locked, calls.releases);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('G17 returns only progress and empty terminal SSE, while HTTP profile/runtime injection stays rejected', async t => {
  const { service, calls } = await fixture(t);
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/chat';
  for (const extra of [{ generationConfigPath: 'arbitrary' }, { retrievalRuntime: {} }, { provider: 'openai' }]) {
    const invalid = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: g17.question, ...extra }) });
    assert.equal(invalid.status, 400);
  }
  const response = await nativeFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: g17.question }) });
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  assert.deepEqual(events.map(frame => frame.event), ['status', 'done']);
  assert.deepEqual(events.at(-1).data.requestPolicy, { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' });
  assert.deepEqual(events.at(-1).data.blocks, []); assert.deepEqual(events.at(-1).data.sources, []);
  for (const name of ['cacheGets', 'cacheSets', 'embeddings', 'queries', 'documentQueries', 'provider', 'generations', 'inspections']) assert.equal(calls[name], 0, name);
});

test('v8 field reservations survive mocked service and buffered HTTP SSE; cache uses the corrected protocol', async t => {
  const entries = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v8-results-agent-review-2026-10-11-1.json'))).cases;
  const entry = entries.find(entry => entry.id.startsWith('H03-'));
  const keys = [];
  const originalGet = AnswerCache.prototype.get;
  t.mock.method(AnswerCache.prototype, 'get', function(key) { keys.push(key); return originalGet.call(this, key); });
  let modelStatus = 'answered';
  const { service, calls } = await fixture(t, {
    rawPoints: entry.result.debug.rankings.map(point => ({ id: point.pointId, score: point.score, payload: chunks.find(chunk => chunk.pointId === point.pointId) })),
    selectorValue: body => {
      const data = JSON.parse(body.input);
      assert.equal(data.serverIncludedPassages.length, 5);
      assert.equal(data.selectionLimit, 1);
      return { status: modelStatus, selections: [] };
    },
  });
  const server = createApp(service).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const response = await nativeFetch('http://127.0.0.1:' + server.address().port + '/api/chat', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: entry.question }) });
  const events = []; for await (const frame of readSse(response.body)) events.push(frame);
  const result = events.at(-1).data;
  assert.equal(result.status, 'answered'); assert.equal(result.blocks.length, 5);
  assert.equal(result.debug.answerProtocol, 'source-selections-1.8.0');
  assert.equal(events.filter(frame => frame.event === 'delta').length, 5);
  assert.ok(events.findIndex(frame => frame.event === 'sources') < events.findIndex(frame => frame.event === 'delta'));
  const config = JSON.parse(await readFile(resolve(root, 'config/generation.openai.json')));
  const schema = JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json')));
  const { HOSTED_SYSTEM } = await import('../src/generation/grounding.js');
  const { hash } = await import('../scripts/validateBaseline.js');
  const identity = { config, schema, prompt: HOSTED_SYSTEM, protocol: 'source-selections-1.4.0',
    answerContextProtocol: 'document-scoped-context-1.1.0', commandRequestProtocol: COMMAND_REQUEST_PROTOCOL,
    observationRequestProtocol: OBSERVATION_REQUEST_PROTOCOL, subjectRequestProtocol: 'subject-request-1.0.0', answerCheckProtocol: 'answer-check-1.2.0', question: entry.question,
    datasetId: q12.result.debug.datasetId, embeddingConfigId: q12.result.debug.embeddingConfigId };
  assert.notEqual(keys[0], hash(JSON.stringify(identity)));
  assert.equal(keys[0], hash(JSON.stringify({ ...identity, protocol: 'source-selections-1.8.0', answerContextProtocol: 'document-scoped-context-1.6.0', subjectRequestProtocol: 'subject-request-1.1.0' })));
  assert.equal((await service.answer(entry.question)).cache.hit, true); assert.equal(calls.generations, 1);
  modelStatus = 'abstained';
  const no = await service.answer(entry.question + ' Explain only the source.');
  assert.equal(no.status, 'abstained'); assert.deepEqual(no.blocks, []);
});
