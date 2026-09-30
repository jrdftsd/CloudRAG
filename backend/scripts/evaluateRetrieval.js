import { resolve } from 'node:path';
import { cpus, totalmem, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { root } from './validateBaseline.js';
import { context, assertReady, saveJson, withCollectionLock } from '../src/retrieval/runtime.js';
import { aggregate, latencySummary } from '../src/retrieval/metrics.js';

try {
  await withCollectionLock(async () => {
    const ctx = await context(); await assertReady(ctx);
    const { questions, ks } = ctx.baseline.benchmark;
    const trialCount = 3;
    const maxK = Math.max(...ks);
    const started = performance.now();
    const warmVector = await ctx.provider.embedQuery(questions[0].question);
    await ctx.store.query(warmVector, ctx.expected.embeddingConfigId, maxK);
    const warmupMs = performance.now() - started;
    const rows = [];
    for (let trial = 0; trial < trialCount; trial++) {
      for (const question of questions) {
        const begin = performance.now();
        const vector = await ctx.provider.embedQuery(question.question);
        const embedded = performance.now();
        const ranking = await ctx.store.query(vector, ctx.expected.embeddingConfigId, maxK);
        const searched = performance.now();
        if (ranking.some((point) => point.payload.embeddingConfigId !== ctx.expected.embeddingConfigId)) throw new Error('Search returned a different embedding profile');
        rows.push({ ...question, trial: trial + 1, ranking, embeddingMs: embedded - begin, searchMs: searched - embedded, totalMs: searched - begin });
      }
      console.log(`Completed retrieval trial ${trial + 1}/${trialCount}.`);
    }
    const summary = {
      evaluatedAt: new Date().toISOString(), corpusVersion: ctx.baseline.manifest.corpusVersion,
      benchmarkVersion: ctx.baseline.benchmark.benchmarkVersion, profile: ctx.expected,
      qdrantVersion: (await ctx.store.request('/')).version, nodeVersion: process.version,
      hardware: { cpu: cpus()[0]?.model, logicalCpus: cpus().length, memoryGiB: totalmem() / 1024 ** 3, os: platform(), osRelease: release() },
      trials: trialCount, questions: questions.length, answerableQuestions: questions.filter((question) => question.answerable).length,
      warmupMs, warmupNote: 'One preliminary embedding/search excluded from metrics. This is not a controlled cold-start measurement.',
      cachePolicy: 'No application vector/query cache. Ollama model and Qdrant remain warm between trials.',
      aggregate: aggregate(rows, ks),
      byCategory: Object.fromEntries(['direct', 'paraphrase', 'cross-section'].map((category) => [category, aggregate(rows.filter((row) => row.category === category), ks)])),
      latency: { embedding: latencySummary(rows.map((row) => row.embeddingMs)), search: latencySummary(rows.map((row) => row.searchMs)), combined: latencySummary(rows.map((row) => row.totalMs)) },
      perQuestion: rows.filter((row) => row.trial === 1).map(({ id, category, question, answerable, relevantEvidence, ranking }) => ({ id, category, question, answerable, relevantEvidence, ranking: ranking.map(({ id: pointId, score, payload }) => ({ pointId, score, evidenceId: payload.evidenceId, headingPath: payload.headingPath, contentPreview: payload.content.slice(0, 320) })) })),
      note: 'Evidence-label retrieval metrics on the development benchmark. Scores are not confidence probabilities. Out-of-corpus questions are excluded from Hit/Recall aggregates. Claim-level grounding and generation are not evaluated.',
    };
    await saveJson(resolve(root, 'evaluation/results/retrieval-latest.json'), { ...summary, trialsRaw: rows });
    await saveJson(resolve(root, 'docs/retrieval-results.json'), summary);
    console.log(JSON.stringify({ aggregate: summary.aggregate, latency: summary.latency }, null, 2));
  });
} catch (error) { console.error(error.message); process.exitCode = 1; }
