import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { checkAnswer, checkProduct } from '../src/generation/answerCheck.js';
import { chunks, open as openService, point } from './answerServiceHarness.js';

const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const trial = await read('docs/wrong-refusals-answer-check-trial-2026-12-31.json'), repeats = await read('docs/wrong-refusals-repeat-test-2026-12-31.json');
const { schema } = await read('docs/stricter-answer-check-second-trial-2026-12-31.json');
const RAW = chunks.filter(chunk => chunk.evidenceId === 'S3_LIFECYCLE_ABORT_MULTIPART' || chunk.evidenceId === 'S3_BUCKET_ARGUMENTS').slice(0, 5).map((chunk, index) => point(chunk, 0.8 - index / 100));
const first = input => ({ status: 'answered', selections: [input.evidence[0].passages[0].selectionId] });
const open = (t, options) => openService(t, { raw: RAW, choose: first, ...options });

const QUESTION = 'Which lifecycle setting clears unfinished uploads from our S3 bucket, and how do I list them?';
const UNANSWERED = 'The passages found don\'t answer this question.';
const part = status => ({ asked: 'hidden-asked-text', quote: 'hidden-quote-text', status });

test('the checks use the wording, schema and effort that passed the trial', async t => {
  const { ask, requests } = await open(t, { check: () => ({ parts: [part('stated'), part('stated')] }) }), { result, events } = await ask(QUESTION);
  assert.equal(result.status, 'answered'); assert.ok(events.includes('delta'));
  assert.deepEqual(requests.map(({ kind, effort, limit }) => [kind, effort, limit]), [['choose', 'none', 800], ...Array(3).fill(['check', 'low', 2000]), ...Array(3).fill(['product', 'low', 2000])]);
  assert.equal(requests[1].instructions, trial.prompt); assert.deepEqual(requests[1].schema, schema);
  assert.equal(result.debug.answerCheck.verdict, 'answered'); assert.deepEqual(result.debug.answerCheck.tries, Array(3).fill({ parts: 2, missing: 0 }));
  assert.doesNotMatch(JSON.stringify(result), /hidden-/);
});

test('a question that is only half answered is declined', async t => {
  const { ask } = await open(t, { check: () => ({ parts: [part('stated'), part('missing')] }) }), { result, events } = await ask(QUESTION);
  assert.equal(result.status, 'abstained'); assert.equal(result.reason, UNANSWERED); assert.deepEqual(result.blocks, []); assert.ok(!events.includes('delta'));
  assert.equal(result.debug.answerCheck.verdict, 'not_answered'); assert.deepEqual(result.debug.answerCheck.tries, Array(3).fill({ parts: 2, missing: 1 }));
  assert.doesNotMatch(JSON.stringify(result), /hidden-/);
});

test('the saved replies are decided as they were in the trials', async () => {
  const usage = { inputTokens: 1, outputTokens: 1 }, inTurn = values => { let index = 0; return { generate: async () => ({ value: values[index++], usage }) }; };
  const passed = async unsure => {
    const ids = { good: [], bad: [] };
    for (const { id, group, question, tries } of trial.cases) if (group !== 'partial' && !(await checkAnswer(inTurn(tries.map(({ parts }) => ({ parts }))), question, [], { unsure })).reason) ids[group === 'good' ? 'good' : 'bad'].push(id);
    return ids;
  };
  const two = await passed(false), three = await passed(true);
  assert.deepEqual(two.bad, ['B01']); assert.equal(two.good.length, 129 - 5);
  assert.deepEqual(three.bad, []); assert.equal(three.good.length, 129 - 8);
  const asked = repeats.products.map(entry => ({ ...entry, values: [...(entry.first ? [entry.first] : []), ...entry.again.map(reply => reply.value)] })), declined = [];
  for (const { id, group, question, values } of asked) if ((await checkProduct(inTurn(values), question)).reason) declined.push([id, group]);
  assert.equal(declined.length, 34); assert.ok(declined.every(([, group]) => ['known', 'unseen-other'].includes(group)));
});
