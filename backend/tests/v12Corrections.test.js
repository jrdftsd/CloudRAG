import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { loadGenerationCounter } from '../src/generation/tokenizer.js';

const original = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v12-results-v12-agent-review-2026-12-23-1.json')));
const P07 = original.cases.find(entry => entry.id === 'P07');
const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const point = (chunk, score = 0.6) => ({ id: chunk.pointId, score, payload: chunk });
const RAW = P07.result.debug.rankings.map(entry => point(chunks.find(chunk => chunk.pointId === entry.pointId), entry.score));

// The real service with the pinned passages; only the network and search are replaced.
// check(input) fakes the second request, which judges the chosen passages; it can also return a Response.
const APPROVED = { asked: 'test', evidence: 'test', verdict: 'answered' };
async function open(t, { raw = RAW, choose = () => ({ status: 'abstained', selections: [] }), check = () => APPROVED, config = 'config/generation.openai.json' } = {}) {
  const previousKey = process.env.OPENAI_API_KEY, model = 'gpt-4.1-mini-2025-04-14';
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const requests = [], local = config.endsWith('local.json') && JSON.parse(await readFile(resolve(root, config))), counter = local && await loadGenerationCounter();
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    if (String(url).endsWith('/api/tags')) return Response.json({ models: [{ name: local.model, digest: local.modelDigest }] });
    if (String(url).endsWith('/api/generate')) {
      const { prompt } = JSON.parse(options.body); requests.push({ kind: 'choose' });
      return new Response(JSON.stringify({ model: local.model, response: JSON.stringify(choose()), done: true, done_reason: 'stop', prompt_eval_count: counter.countTokens(prompt), eval_count: 5, total_duration: 1 }));
    }
    const body = JSON.parse(options.body), input = JSON.parse(body.input), kind = body.text.format.schema.properties.verdict ? 'check' : 'choose';
    requests.push({ kind, instructions: body.instructions, input });
    const value = kind === 'check' ? check(input) : choose(input);
    if (value instanceof Response) return value;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async () => raw,
      queryDocument: async (_vector, _profile, documentId, limit, { pointIds } = {}) => chunks
        .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => point(chunk, 0.5)) } };
  const answers = await createAnswerService({ generationConfigPath: config, retrievalRuntime: {
    context: async () => ctx, assertReady: async () => {}, withCollectionLock: callback => callback() } });
  const ask = async (question, signal) => {
    const events = [];
    try { return { events, result: await answers.answer(question, { signal, emit: async event => { events.push(event); } }) }; }
    catch (error) { return { events, error }; }
  };
  return { ask, requests, close: () => fetchMock.mock.restore() };
}

async function respond(t, question, raw, choose) {
  const service = await open(t, { raw, choose }), { result, events, error } = await service.ask(question);
  service.close();
  if (error) throw error;
  return { result, events, input: service.requests.find(request => request.kind === 'choose')?.input ?? null };
}

const fetched = result => result.debug.answerContext.requestedDocuments.map(entry => [entry.documentId, entry.reason]);
const PUBLIC_ACCESS = 'terraform-aws-s3-bucket-public-access-block', LIFECYCLE = 'terraform-aws-s3-bucket-lifecycle-configuration';
const SETTINGS = ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets'];

test('P07 also gets the passages that say all four settings default to false', async t => {
  const { result, input } = await respond(t, P07.question, RAW);
  assert.deepEqual(fetched(result), [[PUBLIC_ACCESS, 'described-resource-name']]);
  const offered = input.evidence.flatMap(entry => entry.passages).map(passage => passage.text);
  for (const name of SETTINGS) assert.ok(offered.some(text => text.startsWith(`* \`${name}\` -`) && text.includes('Defaults to `false`')), name);
  assert.deepEqual(result.debug.rankings.map(entry => entry.pointId), RAW.map(entry => entry.id));
  for (const { id } of RAW) assert.ok(result.sources.some(source => source.pointId === id));
});

test('a resource counts as named when its own name is written in plain words', async t => {
  for (const [question, documentId] of [['Is the S3 public-access-block resource optional?', PUBLIC_ACCESS], ['Do Public Access Blocks apply to one S3 bucket?', PUBLIC_ACCESS],
    ['What does a lifecycle configuration do to an S3 bucket?', LIFECYCLE], ['Is a server-side encryption configuration required for an S3 bucket?', 'terraform-aws-s3-bucket-server-side-encryption-configuration']])
    assert.deepEqual(fetched((await respond(t, question, RAW)).result), [[documentId, 'described-resource-name']], question);
});

test('quoted, similar or single-word names fetch nothing extra', async t => {
  for (const question of ['The ticket says "public access block". What is an S3 bucket?', 'What does S3 Block Public Access do?', 'How do I stop public access to an S3 bucket?',
    'Is S3 versioning on by default?', 'How is S3 encryption configured?', 'Which public access blocking options does S3 have?'])
    assert.deepEqual(fetched((await respond(t, question, RAW)).result), [], question);
});

test('a plain-word name never takes the place of a document that was already fetched', async t => {
  const selected = async question => (await respond(t, question, RAW)).result.debug.answerContext.requestedDocuments.filter(entry => entry.selected).map(entry => entry.reason);
  assert.deepEqual(await selected('With a public access block in place, compare aws_s3_bucket_versioning and aws_s3_bucket_lifecycle_configuration.'), ['explicit-resource-name', 'explicit-resource-name']);
  assert.deepEqual(await selected('Our S3 bucket has a public access block. How do I delete old versions, and does AWS Config check it?'), ['described-old-version-cleanup', 'named-aws-service']);
  const { result } = await respond(t, 'For aws_s3_bucket_public_access_block, is a public access block required?', RAW);
  assert.deepEqual(fetched(result), [[PUBLIC_ACCESS, 'explicit-resource-name']]);
});

const pick = kind => input => ({ status: 'answered', selections: input.evidence.flatMap(entry => entry.passages).filter(passage => passage.kind === 'code' ? kind !== 'prose' : kind !== 'code' && passage.text.includes('block_public_acls` -')).slice(0, 2).map(passage => passage.selectionId) });
const EXAMPLE_ONLY = /show an example/;

test('P07 is declined when the model picks only the example, and no answer text is sent', async t => {
  const { result, events } = await respond(t, P07.question, RAW, pick('code'));
  assert.equal(result.status, 'abstained'); assert.match(result.reason, EXAMPLE_ONLY); assert.equal(result.answer, result.reason); assert.deepEqual(result.blocks, []);
  assert.ok(result.sources.length); assert.ok(!events.includes('delta')); assert.equal(result.debug.answerCheckProtocol, 'answer-check-1.2.0');
});

const UNSET = ['What is the default for the S3 public access block settings?', 'Are the S3 public access settings true or false by default?', 'What happens if I leave out block_public_acls on my S3 bucket?',
  'In my Terraform code I don\'t give any S3 public access settings. Are they on?', 'In S3, what if I don\'t set ignore_public_acls?', 'If the S3 public access block has no settings filled in, is it on or off?', 'What does S3 do when block_public_policy is omitted?'];

test('example code alone never answers what an unset value means', async t => {
  for (const question of UNSET) {
    const { result } = await respond(t, question, RAW, pick('code'));
    assert.equal(result.status, 'abstained', question); assert.match(result.reason, EXAMPLE_ONLY, question);
  }
});

const WITH_DEFAULTS = [point(chunks.find(chunk => chunk.evidenceId === 'S3_PUBLIC_ACCESS_CONFIG'), 0.7), ...RAW.slice(0, 4)];
test('the same questions are answered when a definition is quoted, with or without the example', async t => {
  for (const question of [P07.question, ...UNSET]) for (const kind of ['prose', 'both']) {
    const { result } = await respond(t, question, WITH_DEFAULTS, pick(kind));
    assert.equal(result.status, 'answered', `${kind}: ${question}`);
  }
});

test('example code still answers a question that asks for code or not about an unset value', async t => {
  for (const question of ['Show me an S3 public access block that doesn\'t rely on the defaults.', 'How do I turn on all four S3 public access settings instead of the defaults?',
    'Can you give me Terraform for an S3 public access block without leaving anything unset?', 'What does an S3 public access block look like in Terraform?',
    'Which S3 resource holds the default encryption settings?', 'The note says "off by default". Which S3 settings block public access?', 'What should I write so the S3 settings aren\'t left at their defaults?']) {
    const { result } = await respond(t, question, RAW, pick('code'));
    assert.equal(result.status, 'answered', question);
  }
});

test('example code answers a plain request for Terraform, or wording that only sounds like an unset value', async t => {
  for (const question of ['Terraform for an S3 bucket with public access blocked by default', 'I need Terraform to block S3 public access by default.', 'Provide the Terraform for an S3 bucket without setting a lifecycle rule.',
    'Which S3 resource blocks public access, not including ACLs?', 'Which S3 resource for public access is not specific to one bucket?']) {
    const { result } = await respond(t, question, RAW, pick('code'));
    assert.equal(result.status, 'answered', question);
  }
  for (const question of ['Terraform for an S3 public access block without the four settings: are they on or off?', 'I have Terraform for an S3 bucket. What is public access by default?', 'What does S3 do if I never specified block_public_acls?', 'In S3, what if block_public_acls isn\'t included?']) {
    const { result } = await respond(t, question, RAW, pick('code'));
    assert.equal(result.status, 'abstained', question);
  }
});

test('every saved right answer made only of code is kept', async () => {
  const { exampleOnlyReason } = await import('../src/generation/answerCheck.js');
  for (const [file, ids] of [['docs/answer-acceptance-v10-results-agent-review-2026-12-20-1.json', ['J03']], ['docs/answer-acceptance-v11-results-v11-agent-review-2026-12-20-1.json', ['L10', 'L11']],
    ['docs/answer-acceptance-v12-results-v12-agent-review-2026-12-23-1.json', ['P09']]]) {
    const { cases } = JSON.parse(await readFile(resolve(root, file)));
    for (const id of ids) { const entry = cases.find(item => item.id === id); assert.equal(exampleOnlyReason(entry.question, entry.result.blocks), null, id); }
  }
});

const trial = JSON.parse(await readFile(resolve(root, 'docs/answer-check-trial-2026-12-24.json')));
const VERSIONING = 'How do I turn on versioning for my DigitalOcean Spaces bucket?';
const first = input => ({ status: 'answered', selections: [input.evidence[0].passages[0].selectionId] });
const UNANSWERED = /don't answer this question/;

test('chosen passages are checked with the tested wording before they are shown', async t => {
  const { ask, requests } = await open(t, { choose: first }), { result, events } = await ask(VERSIONING);
  assert.equal(result.status, 'answered'); assert.ok(events.includes('delta'));
  assert.deepEqual(requests.map(request => request.kind), ['choose', 'check']);
  assert.equal(requests[1].instructions, trial.prompt);
  assert.deepEqual(requests[1].input, { question: VERSIONING, passages: result.blocks.map(block => block.text) });
  // The model's own words about its verdict are unverified, so they stay on the server.
  assert.equal(result.debug.answerCheck.verdict, 'answered'); assert.equal(result.debug.answerCheck.usage.inputTokens, 10); assert.deepEqual(Object.keys(result.debug.answerCheck), ['verdict', 'usage']);
});

test('passages that do not answer the question are never shown or saved for reuse', async t => {
  const { ask, requests } = await open(t, { choose: first, check: () => ({ asked: 'another product', evidence: '', verdict: 'not_answered' }) });
  for (const round of [1, 2]) {
    const { result, events } = await ask(VERSIONING);
    assert.equal(result.status, 'abstained'); assert.match(result.reason, UNANSWERED); assert.equal(result.answer, result.reason);
    assert.deepEqual(result.blocks, []); assert.ok(result.sources.length); assert.ok(!events.includes('delta'));
    assert.equal(result.debug.answerCheck.verdict, 'not_answered'); assert.equal(requests.length, round * 2);
  }
});

test('a check that fails is an error, never an answer, and the next question still works', async t => {
  let reply;
  const { ask } = await open(t, { choose: first, check: () => reply });
  const model = 'gpt-4.1-mini-2025-04-14', done = { model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 } };
  for (const [value, code] of [[new Response('{}', { status: 500 }), 'PROVIDER_FAILED'], [new Response('{}', { status: 429 }), 'API_RATE_LIMITED'],
    [Response.json({ ...done, status: 'incomplete' }), 'OUTPUT_LIMIT'], [Response.json({ ...done, output: [{ content: [{ type: 'refusal', refusal: 'no' }] }] }), 'INVALID_RESPONSE'],
    [{ asked: 'x', evidence: 'x', verdict: 'maybe' }, 'INVALID_RESPONSE'], [{ verdict: 'answered' }, 'INVALID_RESPONSE'], [{ ...APPROVED, extra: 1 }, 'INVALID_RESPONSE']]) {
    reply = value;
    const { result, events, error } = await ask(VERSIONING);
    assert.equal(result, undefined); assert.equal(error.code, code); assert.ok(!events.includes('delta') && !events.includes('done'), code);
  }
  reply = APPROVED;
  assert.equal((await ask(VERSIONING)).result.status, 'answered');
});

test('stopping during the check shows no answer', async t => {
  const controller = new AbortController();
  const { ask } = await open(t, { choose: first, check: () => { controller.abort(); return APPROVED; } });
  const { result, events } = await ask(VERSIONING, controller.signal);
  assert.equal(result, undefined); assert.ok(!events.includes('delta') && !events.includes('done'));
});

test('the check is skipped when there is nothing new to judge', async t => {
  const kinds = async (options, question, times = 1) => { const service = await open(t, options); for (let i = 0; i < times; i++) await service.ask(question); service.close(); return service.requests.map(request => request.kind); };
  assert.deepEqual(await kinds({}, VERSIONING), ['choose']);
  assert.deepEqual(await kinds({ choose: pick('code') }, P07.question), ['choose']);
  assert.deepEqual(await kinds({ choose: first }, VERSIONING, 2), ['choose', 'check']);
});

test('the local model is not used as a checker', async t => {
  const { ask, requests } = await open(t, { config: 'config/generation.local.json', choose: () => ({ status: 'answered', selections: ['C1.P1'] }) });
  const { result, error } = await ask(VERSIONING);
  assert.equal(error, undefined); assert.equal(result.status, 'answered'); assert.equal(result.debug.answerCheck, undefined); assert.equal(requests.length, 1);
});
