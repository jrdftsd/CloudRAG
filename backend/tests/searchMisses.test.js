import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { retrieveAnswerContext } from '../src/generation/answerContext.js';
import { selectSources, makeHostedPrompt } from '../src/generation/grounding.js';
import { hostedInputUpperBound } from '../src/generation/openAiGenerationProvider.js';
import { chunks, open, point } from './answerServiceHarness.js';

// Every indexed passage in order of similarity, saved from the real embedding model.
const { cases } = JSON.parse(await readFile(resolve(root, 'docs/search-misses-search-test-2026-12-31.json'), 'utf8'));
const config = JSON.parse(await readFile(resolve(root, 'config/generation.openai.json'), 'utf8'));
const { documents } = JSON.parse(await readFile(resolve(root, 'data/corpus-manifest.json'), 'utf8'));
const name = entry => `${entry.payload.evidenceId}#${entry.payload.chunkIndex}`;
const find = key => chunks.find(chunk => `${chunk.evidenceId}#${chunk.chunkIndex}` === key);
const known = id => { const entry = cases.find(item => item.id === id); return { ...entry, ranked: entry.ranking.map(([key, score]) => point(find(key), score)) }; };
const listed = keys => keys.map((key, index) => point(find(key), 0.9 - index / 100));

const ctx = { baseline: { manifest: { documents } }, chunks, expected: { embeddingConfigId: 'profile' },
  store: { queryDocument: async (_vector, _profile, documentId, limit, { pointIds, excludedPointIds = [] } = {}) => chunks
    .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId)) && !excludedPointIds.includes(chunk.pointId)).slice(0, limit).map(chunk => point(chunk, 0.5)) } };
const context = (question, ranked, options) => retrieveAnswerContext({ question, vector: [1], rawPoints: ranked.slice(0, 5), rankedPoints: ranked, ctx, ...options });

const ARGUMENTS = [0, 1, 2, 3, 4, 5, 6].map(index => `S3_BUCKET_ARGUMENTS#${index}`);
const PLAIN = 'how do I set up my bucket';

test('every indexed passage is offered, after today\'s passages in today\'s order', async () => {
  for (const id of ['E03', 'E11', 'W13', 'Y02', 'Y03']) {
    const { question, need, ranked } = known(id);
    const today = (await context(question, ranked, { rankedPoints: undefined })).points.map(name), { points, diagnostics } = await context(question, ranked), now = points.map(name);
    assert.ok(need.some(key => !today.includes(key)), id); assert.equal(now.length, chunks.length); assert.equal(new Set(now).size, chunks.length);
    assert.deepEqual(now.slice(0, today.length), today); assert.deepEqual(now.slice(today.length), ranked.map(name).filter(key => !today.includes(key)));
    assert.deepEqual(diagnostics.indexPointIds, points.slice(today.length).map(entry => entry.id));
    assert.ok(diagnostics.sourceOrigins.slice(today.length).every(({ origin, reason }) => origin === 'index' && reason === 'rest-of-index'));
  }
});

test('the passage on unfinished uploads stays out of questions about old versions', async () => {
  const ranked = listed([...ARGUMENTS.slice(0, 5), 'S3_LIFECYCLE_ABORT_MULTIPART#0', 'S3_VERSIONING_CONFIG#0']);
  assert.ok(!(await context('delete old versions of files in my bucket after 30 days', ranked)).points.map(name).includes('S3_LIFECYCLE_ABORT_MULTIPART#0'));
  assert.ok((await context(PLAIN, ranked)).points.map(name).includes('S3_LIFECYCLE_ABORT_MULTIPART#0'));
});

test('a ranked passage that differs from the index is an error, and stopping stops', async () => {
  const ranked = listed([...ARGUMENTS, 'S3_VERSIONING_CONFIG#0']), last = ranked.at(-1), aborted = new AbortController(); aborted.abort();
  await assert.rejects(context(PLAIN, [...ranked.slice(0, -1), { ...last, payload: { ...last.payload, content: 'changed' } }]), /validated ready corpus/);
  await assert.rejects(context(PLAIN, [...ranked.slice(0, -1), { ...last, score: Number.NaN }]), /invalid retrieval score/);
  await assert.rejects(context(PLAIN, ranked, { signal: aborted.signal }), { name: 'AbortError' });
});

test('when the prompt is full, the least similar passages are dropped first', async () => {
  const { question, ranked } = known('E03'), { points } = await context(question, ranked), kept = 12;
  const full = hostedInputUpperBound(makeHostedPrompt(question, points.slice(0, kept).map((entry, index) => ({ sourceId: `C${index + 1}`, pointId: entry.id, score: entry.score, ...entry.payload }))));
  const { sources } = selectSources(points, question, { ...config, contextTokens: full + config.maxOutputTokens + 32 }, hostedInputUpperBound, makeHostedPrompt);
  assert.deepEqual(sources.slice(0, kept).map(source => source.pointId), points.slice(0, kept).map(entry => entry.id)); assert.ok(sources.length < points.length);
});

test('with OpenAI, the whole index fits and the model can answer from any passage', async t => {
  const { question, ranked } = known('E03');
  const pick = input => ({ status: 'answered', selections: [input.evidence.flatMap(source => source.passages).find(passage => passage.text.includes('aws_s3_bucket_public_access_block" "example"')).selectionId] });
  const { ask, searches } = await open(t, { raw: ranked.slice(0, 5), ranking: ranked, choose: pick }), { result } = await ask(question);
  assert.equal(result.status, 'answered'); assert.match(result.answer, /block_public_acls\s+= true/);
  assert.equal(result.sources.length, chunks.length); assert.deepEqual(result.debug.omittedPointIds, []); assert.deepEqual(searches, [chunks.length]);
  assert.deepEqual(result.debug.rankings.map(entry => entry.pointId), ranked.slice(0, 5).map(entry => entry.id));
  assert.equal(result.debug.answerContextProtocol, 'document-scoped-context-1.7.0');
  assert.equal(result.sources.find(source => source.evidenceId === 'S3_PUBLIC_ACCESS_EXAMPLE').retrievalOrigin, 'index');
});

test('the second look still judges the best passage only', async t => {
  const { ranked } = known('E03'), weak = ranked.map(entry => ({ ...entry, score: entry.score - 0.2 }));
  const { ask, requests } = await open(t, { raw: weak.slice(0, 5), ranking: weak }), { result } = await ask('someone deleted a file by mistake, can we get it back');
  assert.match(result.reason, /Please ask about/); assert.deepEqual(result.sources, []); assert.equal(requests.length, 0);
});

test('the local model still gets only today\'s passages', async t => {
  const { question, ranked } = known('E03');
  const { ask, searches } = await open(t, { raw: ranked.slice(0, 5), ranking: ranked, config: 'config/generation.local.json' }), { result } = await ask(question);
  assert.deepEqual(searches, [5]); assert.ok(result.sources.every(source => source.evidenceId === 'S3_BUCKET_ARGUMENTS'));
});
