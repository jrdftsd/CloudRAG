import { context, assertReady, withCollectionLock } from '../src/retrieval/runtime.js';
try {
  const question = process.argv.slice(2).join(' ').trim();
  if (!question) throw new Error('Usage: npm run search -- "How do I enable S3 versioning?"');
  const limit = Number(process.env.RETRIEVAL_TOP_K ?? 5);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('RETRIEVAL_TOP_K must be 1–50');
  await withCollectionLock(async () => {
    const ctx = await context(); await assertReady(ctx);
    const vector = await ctx.provider.embedQuery(question);
    const points = await ctx.store.query(vector, ctx.expected.embeddingConfigId, limit);
    console.log(JSON.stringify(points.map(({ id, score, payload }) => ({ id, score, evidenceId: payload.evidenceId, headingPath: payload.headingPath, canonicalUrl: payload.canonicalUrl, content: payload.content })), null, 2));
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
