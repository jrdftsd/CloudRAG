import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import * as checks from '../src/generation/answerCheck.js';
import { chunks, open as openService, point, STATED } from './answerServiceHarness.js';

const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
// The first trial tested the verdict wording, the second the wording that lists each thing asked.
const one = await read('docs/stricter-answer-check-trial-2026-12-31.json'), two = await read('docs/stricter-answer-check-second-trial-2026-12-31.json');
const RAW = chunks.filter(chunk => chunk.evidenceId === 'S3_LIFECYCLE_ABORT_MULTIPART' || chunk.evidenceId === 'S3_BUCKET_ARGUMENTS').slice(0, 5).map((chunk, index) => point(chunk, 0.8 - index / 100));
const first = input => ({ status: 'answered', selections: [input.evidence[0].passages[0].selectionId] });
const open = (t, options) => openService(t, { raw: RAW, choose: first, ...options });

const QUESTION = 'Which lifecycle setting clears unfinished uploads from our S3 bucket, and how do I list them?';
const UNANSWERED = 'The passages found don\'t answer this question.';
const part = (status, asked = 'hidden-asked-text') => ({ asked, quote: 'hidden-quote-text', status });

test('each thing asked is judged with the tested wording, next to the other checks', async t => {
  const { ask, requests } = await open(t, { parts: () => ({ parts: [part('stated'), part('stated')] }) }), { result, events } = await ask(QUESTION);
  assert.equal(result.status, 'answered'); assert.ok(events.includes('delta'));
  assert.deepEqual(requests.map(request => request.kind), ['choose', 'check', 'parts', 'product']);
  const [, verdict, parts] = requests, input = { question: QUESTION, passages: result.blocks.map(block => block.text) };
  assert.equal(verdict.instructions, one.prompts.a.prompt); assert.deepEqual(verdict.schema, one.prompts.a.schema); assert.deepEqual(verdict.input, input);
  assert.equal(parts.instructions, two.prompt); assert.deepEqual(parts.schema, two.schema); assert.deepEqual(parts.input, input);
  // The model's own words are unverified, so only the counts leave the server.
  assert.deepEqual(Object.keys(result.debug.partsCheck), ['parts', 'missing', 'usage']);
  assert.deepEqual([result.debug.partsCheck.parts, result.debug.partsCheck.missing, result.debug.partsCheck.usage.inputTokens], [2, 0, 10]);
  assert.doesNotMatch(JSON.stringify(result), /hidden-/); assert.equal(result.debug.answerCheckProtocol, 'answer-check-1.4.0');
});

test('a question that is only half answered is declined and not saved for reuse', async t => {
  const { ask, requests } = await open(t, { parts: () => ({ parts: [part('stated'), part('missing')] }) });
  for (const round of [1, 2]) {
    const { result, events } = await ask(QUESTION);
    assert.equal(result.status, 'abstained'); assert.equal(result.reason, UNANSWERED); assert.equal(result.answer, UNANSWERED);
    assert.deepEqual(result.blocks, []); assert.ok(result.sources.length); assert.ok(!events.includes('delta'));
    assert.deepEqual([result.debug.partsCheck.parts, result.debug.partsCheck.missing], [2, 1]); assert.doesNotMatch(JSON.stringify(result), /hidden-/);
    assert.equal(requests.length, round * 4);
  }
});

test('both checks together decide every saved answer as the trials did', async () => {
  const usage = { inputTokens: 1, outputTokens: 1 }, stopped = {};
  for (const [index, { id, group, caughtToday, a, question }] of one.cases.entries()) {
    const { c } = two.cases[index]; assert.equal(two.cases[index].id, id);
    if (c.error) continue;
    const generator = { generate: async (_prompt, schema) => ({ value: schema.properties.verdict ? a.value : c.value, usage }) };
    const reasons = [await checks.checkAnswer(generator, question, []), await checks.checkParts(generator, question, [])].map(check => check.reason);
    assert.deepEqual(reasons, [a.passed ? null : UNANSWERED, c.passed ? null : UNANSWERED], id);
    if (reasons.some(Boolean)) (stopped[group] ??= []).push(id); else assert.ok(!caughtToday, `${id} was caught before`);
  }
  assert.deepEqual(stopped.slipped, ['U04', 'U27', 'U28']); assert.deepEqual(Object.keys(stopped).sort(), ['bad', 'slipped']);
});

test('an unclear or failed reply is an error, never an answer, and the next question still works', async t => {
  let reply;
  const { ask } = await open(t, { parts: () => reply });
  for (const [value, code] of [[new Response('{}', { status: 500 }), 'PROVIDER_FAILED'], [new Response('{}', { status: 429 }), 'API_RATE_LIMITED'], [{ parts: [] }, 'INVALID_RESPONSE'],
    [{ parts: [part('maybe')] }, 'INVALID_RESPONSE'], [{ parts: [{ asked: 'x', status: 'stated' }] }, 'INVALID_RESPONSE'], [{ ...STATED, extra: 1 }, 'INVALID_RESPONSE']]) {
    reply = value;
    const { result, events, error } = await ask(QUESTION);
    assert.equal(result, undefined); assert.equal(error.code, code); assert.ok(!events.includes('delta') && !events.includes('done'), code);
  }
  reply = STATED;
  assert.equal((await ask(QUESTION)).result.status, 'answered');
});

test('stopping while the parts are checked shows no answer', async t => {
  const controller = new AbortController();
  const { ask } = await open(t, { parts: () => { controller.abort(); return STATED; } }), { result, events } = await ask(QUESTION, controller.signal);
  assert.equal(result, undefined); assert.ok(!events.includes('delta') && !events.includes('done'));
});
