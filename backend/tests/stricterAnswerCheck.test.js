import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { checkAnswer, checkProduct } from '../src/generation/answerCheck.js';
import { chunks, open as openService, point } from './answerServiceHarness.js';

const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const wording = await read('docs/stricter-answer-check-second-trial-2026-12-31.json'), trial = await read('docs/gpt-6-luna-check-trial-2026-12-31.json'), products = await read('docs/gpt-6-luna-product-check-trial-low-2026-12-31.json');
const RAW = chunks.filter(chunk => chunk.evidenceId === 'S3_LIFECYCLE_ABORT_MULTIPART' || chunk.evidenceId === 'S3_BUCKET_ARGUMENTS').slice(0, 5).map((chunk, index) => point(chunk, 0.8 - index / 100));
const first = input => ({ status: 'answered', selections: [input.evidence[0].passages[0].selectionId] });
const open = (t, options) => openService(t, { raw: RAW, choose: first, ...options });

const QUESTION = 'Which lifecycle setting clears unfinished uploads from our S3 bucket, and how do I list them?';
const UNANSWERED = 'The passages found don\'t answer this question.';
const part = status => ({ asked: 'hidden-asked-text', quote: 'hidden-quote-text', status });

test('the checks use the wording, schema and effort that passed the trial', async t => {
  const { ask, requests } = await open(t, { check: () => ({ parts: [part('stated'), part('stated')] }) }), { result, events } = await ask(QUESTION);
  assert.equal(result.status, 'answered'); assert.ok(events.includes('delta'));
  assert.deepEqual(requests.map(({ kind, effort, limit }) => [kind, effort, limit]), [['choose', 'none', 800], ['check', 'low', 2000], ['product', 'low', 2000]]);
  assert.equal(requests[1].instructions, wording.prompt); assert.deepEqual(requests[1].schema, wording.schema);
  const { verdict, parts, missing } = result.debug.answerCheck; assert.deepEqual([verdict, parts, missing], ['answered', 2, 0]);
  assert.doesNotMatch(JSON.stringify(result), /hidden-/);
});

test('a question that is only half answered is declined', async t => {
  const { ask } = await open(t, { check: () => ({ parts: [part('stated'), part('missing')] }) }), { result, events } = await ask(QUESTION);
  assert.equal(result.status, 'abstained'); assert.equal(result.reason, UNANSWERED); assert.deepEqual(result.blocks, []); assert.ok(!events.includes('delta'));
  const { verdict, parts, missing } = result.debug.answerCheck; assert.deepEqual([verdict, parts, missing], ['not_answered', 2, 1]);
  assert.doesNotMatch(JSON.stringify(result), /hidden-/);
});

test('the saved replies are decided as they were in the trials', async () => {
  const usage = { inputTokens: 1, outputTokens: 1 }, reply = value => ({ generate: async () => ({ value, usage }) }), refused = {};
  for (const { id, group, question, low: { c } } of trial.cases) {
    const { reason } = await checkAnswer(reply(c.value), question, []);
    assert.equal(reason, c.passed ? null : UNANSWERED, id);
    if (reason) (refused[group] ??= []).push(id);
  }
  assert.equal(refused.slipped.length, 10); assert.equal(refused.good.length, 5);
  const declined = [];
  for (const { id, group, question, value } of products.cases) if ((await checkProduct(reply(value), question)).reason) declined.push([id, group]);
  assert.equal(declined.filter(([, group]) => ['known', 'unseen-other'].includes(group)).length, 34); assert.equal(declined.length, 35);
});
