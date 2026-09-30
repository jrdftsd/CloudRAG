import { context, saveJson, withCollectionLock } from '../src/retrieval/runtime.js';
import { ingestDocument } from '../src/retrieval/ingestion.js';

try {
  await withCollectionLock(async () => {
    const ctx = await context();
    await ctx.store.ensureCollection(ctx.baseline.config, true);
    if (!ctx.stored && (await ctx.store.scroll()).length) throw new Error('Existing nonempty collection has no durable profile; refusing adoption');
    const state = { ...ctx.expected, status: 'ingesting', startedAt: new Date().toISOString(), documents: [] };
    await saveJson(ctx.profilePath, state);
    try {
      for (const document of ctx.baseline.manifest.documents) {
        const chunks = ctx.chunks.filter((chunk) => chunk.documentId === document.documentId);
        const result = await ingestDocument({ document, chunks, provider: ctx.provider, store: ctx.store });
        state.documents.push(result);
        await saveJson(ctx.profilePath, state);
        console.log(`${result.documentId}: ${result.upserted} upserted, ${result.staleDeleted} stale removed.`);
      }
      const actual = await ctx.store.scroll();
      const expectedIds = new Set(ctx.chunks.map((chunk) => chunk.pointId));
      if (actual.length !== expectedIds.size || actual.some((point) => !expectedIds.has(point.id))) throw new Error('Collection has unexpected documents/points. Explicitly resolve removed documents before readiness.');
      state.status = 'ready'; state.completedAt = new Date().toISOString(); state.pointCount = actual.length;
      await saveJson(ctx.profilePath, state);
      console.log(`Ready: ${actual.length} points in ${ctx.store.collection}.`);
    } catch (error) { state.status = 'failed'; state.error = error.message; await saveJson(ctx.profilePath, state); throw error; }
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
