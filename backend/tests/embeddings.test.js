import test from 'node:test';
import assert from 'node:assert/strict';
import { OllamaEmbeddingProvider } from '../src/embeddings/ollamaEmbeddingProvider.js';

const digest = 'a'.repeat(64);
const config = {
  status: 'ready', provider: 'ollama', model: 'nomic-embed-text:v1.5', modelDigest: `sha256:${digest}`,
  dimensions: 3, truncate: false, maxInputTokens: 100,
  documentPrefix: 'search_document: ', queryPrefix: 'search_query: ', tokenizerRevision: 'test',
};
const countTokens = (text) => text.split(/\s+/).filter(Boolean).length + 2;
function setup(change = {}) {
  const requests = [];
  let tagCalls = 0;
  const fetchImpl = async (url, options) => {
    if (options.signal.aborted) throw options.signal.reason;
    const body = options.body && JSON.parse(options.body);
    requests.push({ url, body });
    let data;
    if (url.endsWith('/api/tags')) data = { models: [{ name: config.model, digest: change.changedDuringCall && ++tagCalls > 1 ? 'b'.repeat(64) : change.digest ?? digest }] };
    else if (url.endsWith('/api/show')) data = { template: '{{ .Prompt }}', capabilities: ['embedding'], model_info: { 'nomic-bert.embedding_length': 3, 'nomic-bert.context_length': 100 } };
    else data = {
      model: config.model,
      embeddings: body.input.map(() => change.vector ?? [0.1, 0.2, 0.3]),
      prompt_eval_count: change.tokens ?? body.input.reduce((sum, text) => sum + countTokens(text), 0),
    };
    return new Response(JSON.stringify(data), { status: 200 });
  };
  return { provider: new OllamaEmbeddingProvider({ config, countTokens, tokenizerRevision: 'test', fetchImpl }), requests };
}

test('document/query prefixes are applied exactly once and truncation is disabled', async () => {
  const { provider, requests } = setup();
  await provider.embedDocuments(['one', 'two']);
  await provider.embedQuery('question');
  const embeds = requests.filter((request) => request.url.endsWith('/api/embed'));
  assert.deepEqual(embeds[0].body.input, ['search_document: one', 'search_document: two']);
  assert.deepEqual(embeds[1].body.input, ['search_query: question']);
  for (const request of embeds) {
    assert.equal(request.body.truncate, false);
    assert.equal(request.body.options.num_ctx, 100);
  }
});

test('draft profiles and mismatched tokenizer revisions cannot construct a provider', () => {
  assert.throws(() => new OllamaEmbeddingProvider({ config: { ...config, status: 'draft' }, countTokens, tokenizerRevision: 'test' }), (error) => error.code === 'CONFIG_NOT_READY');
  assert.throws(() => new OllamaEmbeddingProvider({ config, countTokens, tokenizerRevision: 'wrong' }), (error) => error.code === 'TOKENIZER_MISMATCH');
});

test('oversized, empty, and oversized-batch inputs fail before network calls', async () => {
  const { provider, requests } = setup();
  await assert.rejects(provider.embedQuery('word '.repeat(100)), (error) => error.code === 'INPUT_TOO_LARGE');
  await assert.rejects(provider.embedDocuments([' ']), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(provider.embedDocuments(Array(17).fill('text')), (error) => error.code === 'INVALID_INPUT');
  assert.equal(requests.length, 0);
});

test('model digest mismatch blocks inference, including a tag change during inference', async () => {
  const first = setup({ digest: 'b'.repeat(64) });
  await assert.rejects(first.provider.embedQuery('text'), (error) => error.code === 'MODEL_DIGEST_MISMATCH');
  assert.equal(first.requests.some((request) => request.url.endsWith('/api/embed')), false);
  await assert.rejects(setup({ changedDuringCall: true }).provider.embedQuery('text'), (error) => error.code === 'MODEL_DIGEST_MISMATCH');
});

test('wrong dimensions, non-finite/zero vectors, and token mismatch are rejected', async () => {
  for (const vector of [[1], [0, 0, 0], [null, 0.2, 0.3]]) await assert.rejects(setup({ vector }).provider.embedQuery('text'), (error) => error.code === 'INVALID_EMBEDDING_RESPONSE');
  await assert.rejects(setup({ tokens: 1 }).provider.embedQuery('text'), (error) => error.code === 'TOKENIZER_MISMATCH');
});

test('provider HTTP errors are visible and retain status', async () => {
  const provider = new OllamaEmbeddingProvider({ config, countTokens, tokenizerRevision: 'test', fetchImpl: async () => new Response('{"error":"model unavailable"}', { status: 503 }) });
  await assert.rejects(provider.embedQuery('text'), (error) => error.code === 'EMBEDDING_PROVIDER_FAILED' && error.status === 503);
});

test('caller cancellation is distinguished from provider timeout', async () => {
  const { provider } = setup();
  const controller = new AbortController(); controller.abort();
  await assert.rejects(provider.embedQuery('text', { signal: controller.signal }), (error) => error.code === 'CLIENT_CANCELLED');
  const timed = new OllamaEmbeddingProvider({ config, countTokens, tokenizerRevision: 'test', timeoutMs: 5, fetchImpl: async (url, { signal }) => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 1000);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  }) });
  await assert.rejects(timed.embedQuery('text'), (error) => error.code === 'EMBEDDING_TIMEOUT');
});
