import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';
import { loadGenerationCounter } from '../src/generation/tokenizer.js';

const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter();
export const chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
export const point = (chunk, score = 0.6) => ({ id: chunk.pointId, score, payload: chunk });

export const APPROVED = { asked: 'test', evidence: 'test', verdict: 'answered' };
export const STATED = { parts: [{ asked: 'test', quote: 'test', status: 'stated' }] };
const S3 = { product: 'Amazon S3', about: 's3' };

/** Approves every check, for tests about earlier steps. Null when the request isn't a check. */
export function approvedCheck(body, model) {
  const { properties } = JSON.parse(body).text.format.schema, value = properties.verdict ? APPROVED : properties.parts ? STATED : properties.about ? S3 : null;
  return value && Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
}

// The real service with the pinned passages; only the network and search are replaced.
// check(input) fakes the request that judges the chosen passages, parts(input) the one that judges
// each thing asked, and product(input) the one that says which product the question is about. All
// three can also return a Response. ranking is every indexed passage in order, for the wider search.
export async function open(t, { raw, ranking = raw, choose = () => ({ status: 'abstained', selections: [] }), check = () => APPROVED, parts = () => STATED, product = () => S3, config = 'config/generation.openai.json' } = {}) {
  const previousKey = process.env.OPENAI_API_KEY, model = 'gpt-4.1-mini-2025-04-14';
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  const requests = [], searches = [], local = config.endsWith('local.json') && JSON.parse(await readFile(resolve(root, config))), counter = local && await loadGenerationCounter();
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    if (String(url).endsWith('/api/tags')) return Response.json({ models: [{ name: local.model, digest: local.modelDigest }] });
    if (String(url).endsWith('/api/generate')) {
      const { prompt } = JSON.parse(options.body); requests.push({ kind: 'choose' });
      return new Response(JSON.stringify({ model: local.model, response: JSON.stringify(choose()), done: true, done_reason: 'stop', prompt_eval_count: counter.countTokens(prompt), eval_count: 5, total_duration: 1 }));
    }
    const body = JSON.parse(options.body), input = JSON.parse(body.input), { schema } = body.text.format;
    const kind = schema.properties.verdict ? 'check' : schema.properties.parts ? 'parts' : schema.properties.about ? 'product' : 'choose';
    requests.push({ kind, instructions: body.instructions, input, schema });
    const value = { check, parts, product, choose }[kind](input);
    if (value instanceof Response) return value;
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] });
  });
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async (_vector, _profile, limit) => { searches.push(limit); return limit === 5 ? raw : ranking; },
      queryDocument: async (_vector, _profile, documentId, limit, { pointIds } = {}) => chunks
        .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => point(chunk, 0.5)) } };
  const answers = await createAnswerService({ generationConfigPath: config, retrievalRuntime: {
    context: async () => ctx, assertReady: async () => {}, withCollectionLock: callback => callback() } });
  const ask = async (question, signal) => {
    const events = [];
    try { return { events, result: await answers.answer(question, { signal, emit: async event => { events.push(event); } }) }; }
    catch (error) { return { events, error }; }
  };
  return { ask, requests, searches, close: () => fetchMock.mock.restore() };
}
