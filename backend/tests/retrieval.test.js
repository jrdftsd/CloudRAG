import test from 'node:test';
import assert from 'node:assert/strict';
import { ingestDocument } from '../src/retrieval/ingestion.js';
import { scoreAtK, aggregate } from '../src/retrieval/metrics.js';
import { QdrantStore } from '../src/retrieval/qdrant.js';
import { assertReady, withCollectionLock } from '../src/retrieval/runtime.js';
import { mkdtemp, rmdir, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function fixture(failAt) {
  const calls = [];
  const document = { documentId: 'document', contentHash: 'hash' };
  const chunks = [{ documentId: 'document', documentContentHash: 'hash', pointId: 'current', content: 'new content' }];
  const provider = { config: { dimensions: 2 }, embedDocuments: async () => { calls.push('embed'); if (failAt === 'embed') throw new Error('embedding failed'); return { vectors: [[0.5, 0.5]] }; } };
  const store = {
    scroll: async (filter) => { calls.push('scroll'); assert.equal(filter.must[0].match.value, 'document'); return [{ id: 'current' }, { id: 'stale' }]; },
    upsert: async (points) => { calls.push('upsert'); assert.equal(points[0].id, 'current'); if (failAt === 'upsert') throw new Error('upsert failed'); },
    deleteStale: async (id, stale) => { calls.push('delete'); assert.equal(id, 'document'); assert.deepEqual(stale, ['stale']); if (failAt === 'delete') throw new Error('delete failed'); },
  };
  return { document, chunks, provider, store, calls };
}
test('document replacement embeds fully, then upserts, then removes only stale IDs', async () => {
  const input = fixture();
  assert.deepEqual(await ingestDocument(input), { documentId: 'document', upserted: 1, staleDeleted: 1 });
  assert.deepEqual(input.calls, ['embed', 'scroll', 'upsert', 'delete']);
});
test('embedding failure makes no database changes; upsert failure skips cleanup', async () => {
  const first = fixture('embed'); await assert.rejects(ingestDocument(first), /embedding failed/); assert.deepEqual(first.calls, ['embed']);
  const second = fixture('upsert'); await assert.rejects(ingestDocument(second), /upsert failed/); assert.deepEqual(second.calls, ['embed', 'scroll', 'upsert']);
});
test('cleanup failure prevents success; empty or mismatched chunks cannot erase a document', async () => {
  await assert.rejects(ingestDocument(fixture('delete')), /delete failed/);
  const first = fixture(); first.chunks = []; await assert.rejects(ingestDocument(first), /empty/); assert.deepEqual(first.calls, []);
  const second = fixture(); second.chunks[0].documentId = 'wrong'; await assert.rejects(ingestDocument(second), /incompatible/);
});
test('invalid vectors cannot reach upsert', async () => {
  const input = fixture(); input.provider.embedDocuments = async () => ({ vectors: [[NaN, 1]] });
  await assert.rejects(ingestDocument(input), /Invalid document embeddings/); assert.deepEqual(input.calls, []);
});
test('metrics truncate raw ranking before evidence deduplication and exclude unsupported questions', () => {
  const ranking = ['A', 'A', 'B'].map((evidenceId) => ({ payload: { evidenceId } }));
  assert.deepEqual(scoreAtK(ranking, ['A', 'B'], 2), { hit: 1, recall: 0.5, duplicateEvidenceCount: 1 });
  assert.equal(scoreAtK(ranking, [], 3).recall, null);
  assert.equal(scoreAtK(ranking, [], 3).hit, null);
  const rows = [{ ranking, relevantEvidence: ['A', 'B'], answerable: true }, { ranking, relevantEvidence: [], answerable: false }];
  assert.equal(aggregate(rows, [2])[2].recall, 0.5);
});
test('Qdrant search filters the fingerprint; stale deletion scopes both document and point IDs', async () => {
  const requests = [];
  const store = new QdrantStore({ fetchImpl: async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ result: url.includes('/query') ? { points: [] } : { status: 'completed' } }));
  } });
  await store.query([0.5, 0.5], 'profile', 5);
  assert.deepEqual(requests[0].body.filter.must, [{ key: 'embeddingConfigId', match: { value: 'profile' } }]);
  await store.deleteStale('document', ['stale']);
  assert.deepEqual(requests[1].body.filter.must, [{ key: 'documentId', match: { value: 'document' } }, { has_id: ['stale'] }]);
});
test('an existing collection with wrong vector configuration cannot be reused', async () => {
  const store = new QdrantStore({ fetchImpl: async () => new Response(JSON.stringify({ result: { config: { params: { vectors: { size: 384, distance: 'Cosine' } } } } })) });
  await assert.rejects(store.ensureCollection({ dimensions: 768, distance: 'Cosine' }, true), /mismatch/);
});

test('exclusive operation lock rejects concurrent work and releases after failure', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloudrag-lock-test-'));
  const path = join(directory, 'operation.lock');
  try {
    await withCollectionLock(async () => {
      await assert.rejects(withCollectionLock(async () => {}, path), /owns the lock/);
    }, path);
    await assert.rejects(withCollectionLock(async () => { throw new Error('operation failed'); }, path), /operation failed/);
    await assert.rejects(access(path), (error) => error.code === 'ENOENT');
  } finally { await rmdir(directory); }
});

test('readiness rejects failed/incompatible datasets and stale payloads', async () => {
  await assert.rejects(assertReady({ stored: { status: 'failed' } }), /not ready/);
  const ctx = { stored: { status: 'ready', datasetId: 'old' }, expected: { datasetId: 'new' } };
  await assert.rejects(assertReady(ctx), /not ready/);
  const chunk = { pointId: 'current', contentHash: 'correct' };
  Object.assign(ctx, { stored: { status: 'ready', datasetId: 'new' }, baseline: { config: {} }, chunks: [chunk], store: { ensureCollection: async () => {}, scroll: async () => [{ id: 'current', payload: { ...chunk, contentHash: 'stale' } }] } });
  await assert.rejects(assertReady(ctx), /incompatible collection payload/);
});
