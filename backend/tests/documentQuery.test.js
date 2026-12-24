import test from 'node:test';
import assert from 'node:assert/strict';
import { QdrantStore } from '../src/retrieval/qdrant.js';

test('document queries retain the embedding filter and actual vector while raw baseline queries stay unchanged', async () => {
  const calls = [], points = [{ id: 'point', score: 0.7, payload: { documentId: 'named-document' } }];
  const store = new QdrantStore({ fetchImpl: async (_url, options) => {
    calls.push(JSON.parse(options.body)); return Response.json({ result: { points } });
  } });
  const vector = [0.3, 0.7];
  assert.deepEqual(await store.query(vector, 'embedding', 5), points);
  assert.deepEqual(await store.queryDocument(vector, 'embedding', 'named-document', 3), points);
  assert.deepEqual(calls[0], { query: vector, limit: 5, with_payload: true, with_vector: false, filter: { must: [{ key: 'embeddingConfigId', match: { value: 'embedding' } }] } });
  assert.deepEqual(calls[1], { query: vector, limit: 3, with_payload: true, with_vector: false, filter: { must: [{ key: 'embeddingConfigId', match: { value: 'embedding' } }, { key: 'documentId', match: { value: 'named-document' } }] } });
  for (const [documentId, limit] of [['../../private', 3], ['document', 4], ['document', 0], ['document', 2.5]]) await assert.rejects(store.queryDocument(vector, 'embedding', documentId, limit), /bounded document/);
  assert.equal(calls.length, 2);
});

test('caller cancellation propagates through raw and supplemental queries without wrapping the abort reason', async () => {
  for (const method of ['raw', 'document']) {
    const controller = new AbortController(), reason = new DOMException('Stopped', 'AbortError');
    const store = new QdrantStore({ fetchImpl: async (_url, options) => {
      assert.equal(options.signal.aborted, false);
      controller.abort(reason); options.signal.throwIfAborted();
    } });
    const promise = method === 'raw' ? store.query([1], 'embedding', 5, { signal: controller.signal }) : store.queryDocument([1], 'embedding', 'document', 3, { signal: controller.signal });
    await assert.rejects(promise, error => error === reason);
  }
  let called = false;
  const store = new QdrantStore({ fetchImpl: async () => { called = true; } });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(store.queryDocument([1], 'embedding', 'document', 3, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(called, false);
});

test('trusted point targeting keeps real-vector document/profile filters and a bounded exact ID set', async () => {
  const calls = [], ids = ['11111111-1111-5111-8111-111111111111', '22222222-2222-5222-8222-222222222222'];
  const store = new QdrantStore({ fetchImpl: async (_url, options) => { calls.push(JSON.parse(options.body)); return Response.json({ result: { points: [] } }); } });
  const vector = [0.2, 0.8];
  await store.queryDocument(vector, 'embedding', 'named-document', 2, { pointIds: ids });
  assert.deepEqual(calls[0], { query: vector, limit: 2, with_payload: true, with_vector: false, filter: { must: [{ key: 'embeddingConfigId', match: { value: 'embedding' } }, { key: 'documentId', match: { value: 'named-document' } }, { has_id: ids }] } });
  for (const pointIds of [[], ['../../private'], [ids[0], ids[0]], ['11111111-1111-4111-8111-111111111111'], 'point']) await assert.rejects(store.queryDocument(vector, 'embedding', 'named-document', Array.isArray(pointIds) ? Math.max(1, pointIds.length) : 1, { pointIds }), /bounded document point targets/);
  await assert.rejects(store.queryDocument(vector, 'embedding', 'named-document', 1, { pointIds: ids }), /bounded document point targets/);
  assert.equal(calls.length, 1);
  const controller = new AbortController(), reason = new DOMException('Stopped exact query', 'AbortError');
  store.fetch = async (_url, options) => { controller.abort(reason); options.signal.throwIfAborted(); };
  await assert.rejects(store.queryDocument(vector, 'embedding', 'named-document', 2, { pointIds: ids, signal: controller.signal }), (error) => error === reason);
});

test('trusted exclusions narrow a document search and reject malformed or repeated IDs', async () => {
  const calls = [], id = '11111111-1111-5111-8111-111111111111', vector = [0.2, 0.8];
  const store = new QdrantStore({ fetchImpl: async (_url, options) => { calls.push(JSON.parse(options.body)); return Response.json({ result: { points: [] } }); } });
  const must = [{ key: 'embeddingConfigId', match: { value: 'embedding' } }, { key: 'documentId', match: { value: 'named-document' } }];
  await store.queryDocument(vector, 'embedding', 'named-document', 3, { excludedPointIds: [id] });
  assert.deepEqual(calls[0].filter, { must, must_not: [{ has_id: [id] }] });
  await store.queryDocument(vector, 'embedding', 'named-document', 3);
  assert.deepEqual(calls[1].filter, { must });
  for (const excludedPointIds of [[], ['../../private'], [id, id], 'point']) await assert.rejects(store.queryDocument(vector, 'embedding', 'named-document', 3, { excludedPointIds }), /bounded document exclusions/);
  assert.equal(calls.length, 2);
});
