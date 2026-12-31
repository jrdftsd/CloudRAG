import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { REFUSED, chunks, open, point } from './answerServiceHarness.js';

const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const trial = await read('docs/other-products-trial-2026-12-31.json');
const v13 = await read('docs/answer-acceptance-v13-results-v13-agent-review-2026-12-31-1.json'), v12 = await read('docs/answer-acceptance-v12-results-v12-agent-review-2026-12-23-1.json');
const saved = id => (id.startsWith('P') ? v12 : v13).cases.find(entry => entry.id === id);
const ranked = entry => entry.result.debug.rankings.map(({ pointId, score }) => point(chunks.find(chunk => chunk.pointId === pointId), score));
const first = input => ({ status: 'answered', selections: [input.evidence[0].passages[0].selectionId] });

const OTHER_PRODUCT = 'This question seems to be about another product. These documents only cover Amazon S3.';
const other = product => () => ({ product, about: 'other' });
const S3_QUESTION = 'our backup tool writes to an s3 bucket with versioning on. can we get an overwritten file back';

function assertWithheld({ result, events }, reason) {
  assert.equal(result.status, 'abstained'); assert.equal(result.reason, reason); assert.equal(result.answer, reason);
  assert.deepEqual(result.blocks, []); assert.ok(result.sources.length); assert.ok(!events.includes('delta'));
}

test('W14, W15 and P14 are declined as questions about another product', async t => {
  for (const [id, product] of [['W14', 'wasabi'], ['W15', 'cloudflare r2'], ['P14', 'Nextcloud']]) {
    const entry = saved(id), service = await open(t, { raw: ranked(entry), choose: () => entry.selection, product: other(product) });
    assertWithheld(await service.ask(entry.question), OTHER_PRODUCT);
    service.close();
  }
});

test('a question about S3 that names another tool is still answered', async t => {
  const { ask } = await open(t, { raw: ranked(saved('W14')), choose: first, product: () => ({ product: 'Amazon S3', about: 's3' }) });
  const { result, events } = await ask(S3_QUESTION);
  assert.equal(result.status, 'answered'); assert.ok(events.includes('delta'));
});

test('the product is judged from the question alone, with the tested wording', async t => {
  const { ask, requests } = await open(t, { raw: ranked(saved('W14')), choose: first });
  const { result } = await ask(S3_QUESTION);
  assert.deepEqual(requests.map(request => request.kind).sort(), ['check', 'check', 'check', 'choose', 'product', 'product', 'product']);
  const sent = requests.find(request => request.kind === 'product');
  assert.equal(sent.instructions, trial.prompt); assert.deepEqual(sent.schema, trial.schema); assert.deepEqual(sent.input, { question: S3_QUESTION });
  // The product name is the model's own unverified text, so it stays on the server.
  assert.equal(result.debug.productCheck.about, 's3'); assert.deepEqual(Object.keys(result.debug.productCheck), ['about', 'tries', 'usage']);
  assert.equal(result.debug.answerCheckProtocol, 'answer-check-1.6.0');
});

test('another product is the reason shown even when the passages also fall short', async t => {
  let about;
  const { ask } = await open(t, { raw: ranked(saved('W14')), choose: first, check: () => REFUSED, product: () => ({ product: 'x', about }) });
  about = 'other'; assertWithheld(await ask(saved('W14').question), OTHER_PRODUCT);
  about = 's3'; assertWithheld(await ask(S3_QUESTION), 'The passages found don\'t answer this question.');
});

test('an unclear or failed product check is an error, never an answer', async t => {
  let reply;
  const { ask } = await open(t, { raw: ranked(saved('W14')), choose: first, product: () => reply instanceof Response ? reply.clone() : reply });
  for (const [value, code] of [[new Response('{}', { status: 500 }), 'PROVIDER_FAILED'], [new Response('{}', { status: 429 }), 'API_RATE_LIMITED'],
    [{ product: 'x', about: 'maybe' }, 'INVALID_RESPONSE'], [{ product: 'x' }, 'INVALID_RESPONSE'], [{ product: 'x', about: 's3', extra: 1 }, 'INVALID_RESPONSE']]) {
    reply = value;
    const { result, events, error } = await ask(S3_QUESTION);
    assert.equal(result, undefined); assert.equal(error.code, code); assert.ok(!events.includes('delta') && !events.includes('done'), code);
  }
  reply = { product: 'Amazon S3', about: 's3' };
  assert.equal((await ask(S3_QUESTION)).result.status, 'answered');
});

test('a declined question about another product is not saved, and an answered one is not checked again', async t => {
  let about = 'other';
  const { ask, requests } = await open(t, { raw: ranked(saved('W14')), choose: first, product: () => ({ product: 'x', about }) });
  const asked = async question => { const before = requests.length; await ask(question); return requests.length - before; };
  assert.deepEqual([await asked(saved('W14').question), await asked(saved('W14').question)], [7, 7]);
  about = 's3'; assert.deepEqual([await asked(S3_QUESTION), await asked(S3_QUESTION)], [7, 0]);
});

test('stopping during the product check shows no answer', async t => {
  const controller = new AbortController();
  const { ask } = await open(t, { raw: ranked(saved('W14')), choose: first, product: () => { controller.abort(); return { product: 'Amazon S3', about: 's3' }; } });
  const { result, events } = await ask(S3_QUESTION, controller.signal);
  assert.equal(result, undefined); assert.ok(!events.includes('delta') && !events.includes('done'));
});
