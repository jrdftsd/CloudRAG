import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { loadGenerationCounter } from '../src/generation/tokenizer.js';
import { OllamaGenerationProvider } from '../src/generation/ollamaGenerationProvider.js';
import { makePrompt } from '../src/generation/grounding.js';

try {
  const config = JSON.parse(await readFile(resolve(root, 'config/generation.local.json'), 'utf8'));
  const counter = await loadGenerationCounter();
  const show = await (await fetch('http://127.0.0.1:11434/api/show', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: config.model, verbose: true }), signal: AbortSignal.timeout(30000) })).json();
  const vocab = show.model_info?.['tokenizer.ggml.tokens'];
  const hf = JSON.parse(await readFile(resolve(root, 'data/tokenizers/qwen2.5-coder-7b-instruct/tokenizer.json'), 'utf8'));
  const combinedVocab = { ...hf.model.vocab, ...Object.fromEntries(hf.added_tokens.map((t) => [t.content, t.id])) };
  if (!vocab?.length || Object.entries(combinedVocab).some(([token, id]) => vocab[id] !== token)) throw new Error('Qwen vocabulary ID mismatch');
  if (show.model_info['tokenizer.ggml.add_bos_token'] !== false || show.model_info['qwen2.context_length'] < config.contextTokens) throw new Error('Unsupported generation metadata');
  const schema = { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } }, additionalProperties: false };
  const provider = new OllamaGenerationProvider({ config: { ...config, maxOutputTokens: 40 }, countTokens: counter.countTokens, tokenizerRevision: counter.revision });
  const probes = [];
  for (const question of ['S3 bucket: reply with JSON {"ok":true}.', 'S3 café 東京 bucket 😀: reply with JSON {"ok":true}.']) {
    const prompt = makePrompt(question, []);
    const result = await provider.generate(prompt, schema);
    probes.push({ question, ...result });
  }
  await saveJson(resolve(root, 'docs/generation-verification.json'), { verifiedAt: new Date().toISOString(), config, vocabularyIdsVerified: Object.keys(combinedVocab).length, nativeContextTokens: show.model_info['qwen2.context_length'], probes });
  console.log('Pinned generation vocabulary and runtime input-token parity verified.');
} catch (error) { console.error(error.code ?? 'VERIFICATION_FAILED', error.message); process.exitCode = 1; }
