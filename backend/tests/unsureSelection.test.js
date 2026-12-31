import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { compactSchema } from '../src/generation/compact.js';
import { SYSTEM, makePrompt } from '../src/generation/grounding.js';
import { APPROVED, REFUSED, chunks, open as openService, point } from './answerServiceHarness.js';

const RAW = chunks.filter(chunk => chunk.evidenceId === 'AWS_S3_DURABILITY').map((chunk, index) => point(chunk, 0.8 - index / 100));
const QUESTION = 'what uptime does aws say S3 standard is built for?', UNANSWERED = 'The passages found don\'t answer this question.';
const choose = status => input => ({ status, selections: [input.evidence[0].passages[0].selectionId] });
const inTurn = replies => { let index = 0; return () => replies[index++]; };
async function ask(t, options, question = QUESTION) {
  const service = await openService(t, { raw: RAW, ...options }), reply = await service.ask(question);
  service.close();
  return { ...reply, requests: service.requests };
}

test('when the model is unsure, all three replies have to agree', async t => {
  for (const [status, replies, answered] of [['answered', [APPROVED, REFUSED, APPROVED], true], ['unsure', [APPROVED, REFUSED, APPROVED], false], ['unsure', [APPROVED, APPROVED, APPROVED], true]]) {
    const { result, events } = await ask(t, { choose: choose(status), check: inTurn(replies) });
    assert.equal(result.status, answered ? 'answered' : 'abstained', status); assert.equal(result.reason, answered ? '' : UNANSWERED);
    assert.equal(events.includes('delta'), answered); assert.equal(result.debug.selectionStatus, status);
  }
});

test('the hosted model can only answer or be unsure, and names a passage either way', async t => {
  const { requests: [sent] } = await ask(t, { choose: choose('unsure') }), { status, selections } = sent.schema.properties;
  assert.deepEqual(status.enum, ['answered', 'unsure']); assert.equal(selections.minItems, 1); assert.equal(selections.maxItems, 6);
  assert.match(sent.instructions, /"unsure"/); assert.doesNotMatch(sent.instructions, /abstained/);
});

test('an unsure reply without a passage, or a refusal by OpenAI, is declined without a check', async t => {
  const refusal = () => Response.json({ model: 'gpt-6-luna', status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'refusal', refusal: 'no' }] }] });
  for (const reply of [() => ({ status: 'unsure', selections: [] }), refusal]) {
    const { result, requests } = await ask(t, { choose: reply });
    assert.equal(result.status, 'abstained'); assert.deepEqual(result.blocks, []); assert.deepEqual(requests.map(request => request.kind), ['choose']);
  }
});

test('the server\'s own passages can be enough, also when the model is unsure', async t => {
  const raw = chunks.filter(chunk => chunk.evidenceId === 'S3_PUBLIC_ACCESS_CONFIG').map(chunk => point(chunk, 0.8)), question = 'For my S3 bucket, explain the fields block_public_acls, block_public_policy, ignore_public_acls and restrict_public_buckets.';
  const service = await openService(t, { raw, choose: () => ({ status: 'unsure', selections: [] }) }), { result } = await service.ask(question), { selections } = service.requests[0].schema.properties;
  assert.equal(selections.minItems, 0); assert.equal(selections.maxItems, 2);
  assert.equal(result.status, 'answered'); assert.equal(result.blocks.length, 4); assert.equal(result.debug.answerCheck.needed, 3);
});

test('the local model keeps its own instructions and reply format', async () => {
  const sources = [{ sourceId: 'C1', sourceType: 'aws', headingPath: ['Data protection'], content: RAW[0].payload.content }];
  assert.deepEqual(compactSchema(sources).properties.status.enum, ['answered', 'abstained']);
  assert.ok(makePrompt(QUESTION, sources).startsWith(`<|im_start|>system\n${SYSTEM}<|im_end|>`)); assert.doesNotMatch(SYSTEM, /unsure/);
  const { promptVersion } = JSON.parse(await readFile(resolve(root, 'config/generation.local.json'), 'utf8')); assert.equal(promptVersion, '3.1.0');
});
