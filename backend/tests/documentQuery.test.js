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
