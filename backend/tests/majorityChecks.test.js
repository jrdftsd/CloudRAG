import test from 'node:test';
import assert from 'node:assert/strict';
import { APPROVED, REFUSED, chunks, open as openService, point } from './answerServiceHarness.js';

const RAW = chunks.filter(chunk => chunk.evidenceId === 'AWS_S3_DURABILITY').map((chunk, index) => point(chunk, 0.8 - index / 100));
const QUESTION = 'what uptime does aws say S3 standard is built for?', S3 = { product: 'hidden-name', about: 's3' }, OTHER = { product: 'hidden-name', about: 'other' };
const UNANSWERED = 'The passages found don\'t answer this question.', OTHER_PRODUCT = 'This question seems to be about another product. These documents only cover Amazon S3.';
const choose = status => input => ({ status, selections: [input.evidence[0].passages[0].selectionId] });
const inTurn = replies => { let index = 0; return () => replies[index++]; };
const ask = async (t, { check = Array(3).fill(APPROVED), product = Array(3).fill(S3), status = 'answered' }) => {
  const service = await openService(t, { raw: RAW, choose: choose(status), check: inTurn(check), product: inTurn(product) }), reply = await service.ask(QUESTION);
  service.close();
  return { ...reply, requests: service.requests };
};

test('both checks are asked three times, and two of three decide', async t => {
  for (const [replies, expected] of [
    [{ check: [APPROVED, REFUSED, APPROVED] }, null], [{ check: [REFUSED, APPROVED, REFUSED] }, UNANSWERED],
    [{ product: [OTHER, S3, S3] }, null], [{ product: [OTHER, S3, OTHER] }, OTHER_PRODUCT]]) {
    const { result, events, requests } = await ask(t, replies);
    assert.equal(result.status, expected ? 'abstained' : 'answered'); assert.equal(result.reason, expected ?? '');
    assert.equal(events.includes('delta'), !expected); assert.equal(result.blocks.length, expected ? 0 : 1);
    for (const kind of ['check', 'product']) {
      const sent = requests.filter(request => request.kind === kind);
      assert.equal(sent.length, 3); assert.deepEqual(sent[1], sent[0]); assert.deepEqual(sent[2], sent[0]);
    }
  }
});

test('one failed or unclear reply is an error, even when the other two agree', async t => {
  const failed = () => new Response('{}', { status: 500 });
  for (const [replies, code] of [[{ check: [APPROVED, APPROVED, failed()] }, 'PROVIDER_FAILED'], [{ check: [APPROVED, { parts: [] }, APPROVED] }, 'INVALID_RESPONSE'],
    [{ product: [failed(), S3, S3] }, 'PROVIDER_FAILED'], [{ product: [S3, S3, { product: 'x' }] }, 'INVALID_RESPONSE']]) {
    const { result, events, error } = await ask(t, replies);
    assert.equal(result, undefined); assert.equal(error.code, code); assert.ok(!events.includes('delta') && !events.includes('done'));
  }
});

test('the record shows every reply and all tokens used, but none of the model\'s own words', async t => {
  const { result } = await ask(t, { check: [APPROVED, REFUSED, APPROVED], product: [S3, OTHER, S3] }), { answerCheck, productCheck } = result.debug;
  assert.equal(answerCheck.verdict, 'answered'); assert.equal(answerCheck.needed, 2);
  assert.deepEqual(answerCheck.tries, [{ parts: 1, missing: 0 }, { parts: 1, missing: 1 }, { parts: 1, missing: 0 }]);
  assert.equal(productCheck.about, 's3'); assert.deepEqual(productCheck.tries, ['s3', 'other', 's3']);
  for (const { usage } of [answerCheck, productCheck]) assert.deepEqual([usage.inputTokens, usage.outputTokens, usage.provider], [30, 15, 'openai']);
  assert.doesNotMatch(JSON.stringify(result), /hidden-name/);
});
