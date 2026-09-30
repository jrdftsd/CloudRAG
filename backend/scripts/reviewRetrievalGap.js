import { resolve } from 'node:path';
import { context, assertReady, withCollectionLock, saveJson } from '../src/retrieval/runtime.js';
import { root } from './validateBaseline.js';

// Diagnostic queries only: do not change the benchmark, collection, or runtime ranking.
try {
  await withCollectionLock(async () => {
    const ctx = await context();
    await assertReady(ctx);
    const original = ctx.baseline.benchmark.questions.find((q) => q.id === 's3-12');
    if (!original) throw new Error('Missing s3-12 benchmark question');
    const probes = [
      { id: 'original', question: original.question },
      { id: 'aws-only', question: 'What does AWS recommend to prevent public bucket access?' },
      { id: 'explicit-protection', question: 'What are the Amazon S3 security best practices for using S3 Block Public Access?' },
      { id: 'terraform-only', question: 'Which Terraform example configures S3 public access protections?' },
    ];
    const runs = [];
    for (const probe of probes) {
      const vector = await ctx.provider.embedQuery(probe.question);
      const points = await ctx.store.query(vector, ctx.expected.embeddingConfigId, ctx.chunks.length);
      runs.push({ ...probe, ranking: points.map(({ id, score, payload }, index) => ({ rank: index + 1, pointId: id, score, evidenceId: payload.evidenceId, documentId: payload.documentId })) });
    }
    const report = {
      capturedAt: new Date().toISOString(), kind: 'development-diagnostic',
      collection: ctx.expected.collection, datasetId: ctx.expected.datasetId,
      embeddingConfigId: ctx.expected.embeddingConfigId, pointCount: ctx.chunks.length,
      benchmarkVersion: ctx.baseline.benchmark.benchmarkVersion,
      relevantEvidence: original.relevantEvidence,
      inspectedChunks: ctx.chunks.filter((c) => original.relevantEvidence.includes(c.evidenceId)),
      runs,
    };
    await saveJson(resolve(root, 'docs/retrieval-gap-review.json'), report);
    console.log(JSON.stringify(runs.map(({ id, ranking }) => ({ id, top3: ranking.slice(0, 3), awsGuidance: ranking.filter((p) => p.evidenceId === 'AWS_S3_PUBLIC_ACCESS_GUIDANCE') })), null, 2));
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
