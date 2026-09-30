import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { context, assertReady, withCollectionLock, saveJson } from '../src/retrieval/runtime.js';
import { ingestDocument } from '../src/retrieval/ingestion.js';
import { uuidV5, hash } from '../src/chunking/identity.js';

try {
  await withCollectionLock(async () => {
    const ctx = await context(); await assertReady(ctx);
    const document = ctx.baseline.manifest.documents[0];
    const chunks = ctx.chunks.filter((chunk) => chunk.documentId === document.documentId);
    const staleId = uuidV5('cloudrag-local-stale-chunk-verification-v1');
    if ((await ctx.store.scroll({ must: [{ has_id: [staleId] }] })).length) throw new Error('Probe ID already exists; run normal ingestion before retrying');
    const content = '# Obsolete verification chunk\n\nThis synthetic chunk must be removed during re-ingestion.';
    const vector = (await ctx.provider.embedDocuments([content])).vectors[0];
    await ctx.store.upsert([{ id: staleId, vector, payload: { ...chunks[0], pointId: staleId, chunkIndex: 999, content, contentHash: hash(content) } }]);
    let staleReadinessRejected = false;
    try { await assertReady(ctx); } catch (error) { if (/point count/.test(error.message)) staleReadinessRejected = true; else throw error; }
    if (!staleReadinessRejected) throw new Error('Unexpected stale point did not block readiness');
    const replacement = await ingestDocument({ document, chunks, provider: ctx.provider, store: ctx.store });
    if (replacement.staleDeleted !== 1) throw new Error('Expected exactly one obsolete probe to be removed');
    await assertReady(ctx);
    const repeat = await ingestDocument({ document, chunks, provider: ctx.provider, store: ctx.store });
    if (repeat.staleDeleted !== 0) throw new Error('Unchanged re-ingestion removed unexpected points');
    await assertReady(ctx);
    const report = { verifiedAt: new Date().toISOString(), collection: ctx.store.collection, embeddingConfigId: ctx.expected.embeddingConfigId, staleReadinessRejected, replacement, repeat, finalPointCount: (await ctx.store.scroll()).length, note: 'Live stale-point cleanup and unchanged re-ingestion checked against local Qdrant. Other failure paths are covered by unit tests.' };
    await saveJson(resolve(root, 'docs/ingestion-verification.json'), report);
    console.log(JSON.stringify(report, null, 2));
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
