import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadBaseline, validateBaseline, loadValidators, root } from './validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { profileFingerprint } from '../src/chunking/identity.js';
import { OllamaEmbeddingProvider } from '../src/embeddings/ollamaEmbeddingProvider.js';

const writeJson = async (path, data) => {
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await rename(temp, path);
};

try {
  const baseline = await loadBaseline();
  const validators = await loadValidators();
  await validateBaseline(baseline, validators);
  const { countTokens, revision } = await loadTokenCounter();
  const baseUrl = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
  const direct = async (path, body) => {
    const response = await fetch(baseUrl + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(60000) });
    const data = await response.json();
    if (!response.ok) throw new Error(`Ollama ${response.status}: ${data.error}`);
    return data;
  };
  const tags = await direct('/api/tags');
  const model = 'nomic-embed-text:v1.5';
  const installed = tags.models.find((entry) => entry.name === model);
  if (!installed) throw new Error(`Run ollama pull ${model} first`);
  const show = await direct('/api/show', { model, verbose: true });
  const info = show.model_info;
  const tokenizer = JSON.parse(await readFile(resolve(root, 'data/tokenizers/nomic-embed-text-v1.5/tokenizer.json'), 'utf8'));
  const vocabulary = tokenizer.model.vocab;
  const gguf = info['tokenizer.ggml.tokens'];
  // GGUF BERT stores regular tokens with a word-start marker and strips ##
  // from continuation pieces. Compare IDs after that representation conversion.
  if (gguf?.length !== Object.keys(vocabulary).length || !Object.entries(vocabulary).every(([token, id]) => gguf[id] === token || gguf[id] === (token.startsWith('##') ? token.slice(2) : `▁${token}`))) throw new Error('Installed GGUF vocabulary does not match the pinned tokenizer');
  for (const [field, expected] of [['bos_token_id', 101], ['cls_token_id', 101], ['eos_token_id', 102], ['seperator_token_id', 102], ['unknown_token_id', 100]]) {
    if (info[`tokenizer.ggml.${field}`] !== expected) throw new Error(`Tokenizer special token differs: ${field}`);
  }
  const candidate = { ...baseline.config, status: 'ready', model, modelDigest: `sha256:${installed.digest.replace(/^sha256:/, '')}`, dimensions: info['nomic-bert.embedding_length'], maxInputTokens: info['nomic-bert.context_length'], tokenizerRevision: revision };
  if (!validators.EmbeddingConfig(candidate)) throw new Error(`Invalid candidate profile: ${JSON.stringify(validators.EmbeddingConfig.errors)}`);
  const provider = new OllamaEmbeddingProvider({ config: candidate, countTokens, tokenizerRevision: revision, baseUrl });
  await provider.verify();
  const probes = ['How do I enable S3 versioning?', 'Café naïve résumé 中文 punctuation!?', 'resource "aws_s3_bucket" "demo" {\n bucket = "example-bucket"\n}', 'AWS_S3 hello-world\twith whitespace\n'];
  const parity = [];
  for (const text of probes) {
    const result = await provider.embedDocuments([text]);
    const expected = countTokens(candidate.documentPrefix + text);
    if (result.inputTokens !== expected) throw new Error(`Tokenizer count differs: expected ${expected}, Ollama ${result.inputTokens}`);
    parity.push({ text, tokens: expected });
  }
  const boundaryInput = 'hello '.repeat(candidate.maxInputTokens - 2);
  const atLimit = await provider.request('/api/embed', { model, input: boundaryInput, truncate: false, options: { num_ctx: candidate.maxInputTokens } });
  if (atLimit.prompt_eval_count !== candidate.maxInputTokens || atLimit.embeddings?.[0]?.length !== candidate.dimensions) throw new Error('Exact model boundary was not accepted as expected');
  let overLimitRejected = false;
  try { await provider.request('/api/embed', { model, input: boundaryInput + 'hello ', truncate: false, options: { num_ctx: candidate.maxInputTokens } }); }
  catch (error) { if (error.status === 400 && /context length/.test(error.message)) overLimitRejected = true; else throw error; }
  if (!overLimitRejected) throw new Error('Ollama did not reject an over-limit input');
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find((entry) => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: candidate, countTokens }));
  }
  const embedded = [];
  for (let index = 0; index < chunks.length; index += 8) {
    const batch = chunks.slice(index, index + 8);
    const result = await provider.embedDocuments(batch.map((chunk) => chunk.content));
    const expected = batch.reduce((sum, chunk) => sum + countTokens(candidate.documentPrefix + chunk.content), 0);
    if (result.inputTokens !== expected) throw new Error('Corpus tokenizer counts differ from Ollama');
    for (const [offset, chunk] of batch.entries()) embedded.push({ pointId: chunk.pointId, evidenceId: chunk.evidenceId, contentHash: chunk.contentHash, vector: result.vectors[offset] });
    console.log(`Embedded ${Math.min(index + 8, chunks.length)}/${chunks.length} document chunks.`);
  }
  const queries = [];
  for (const question of baseline.benchmark.questions) {
    const result = await provider.embed([question.question], 'query');
    if (result.inputTokens !== countTokens(candidate.queryPrefix + question.question)) throw new Error('Query tokenizer counts differ from Ollama');
    queries.push({ questionId: question.id, vector: result.vectors[0] });
  }
  const embeddingConfigId = profileFingerprint(candidate);
  const report = {
    verifiedAt: new Date().toISOString(), ollamaVersion: (await direct('/api/version')).version,
    model, modelDigest: candidate.modelDigest, dimensions: candidate.dimensions,
    effectiveInputTokens: candidate.maxInputTokens, advertisedParameters: show.parameters,
    template: show.template, vocabularySize: gguf.length, vocabularyIdsMatch: true,
    countParityProbes: parity, boundaryAcceptedTokens: atLimit.prompt_eval_count,
    overLimitRejected, corpusChunksEmbedded: embedded.length, benchmarkQueriesEmbedded: queries.length,
    corpusAndQueryTokenCountsMatch: true, embeddingConfigId,
    note: 'Embedding verification only; no Qdrant writes or retrieval evaluation.',
  };
  await mkdir(resolve(root, 'data/generated'), { recursive: true });
  await writeJson(resolve(root, 'data/generated/embeddings-local.json'), { embeddingConfigId, profile: candidate, corpusVersion: baseline.manifest.corpusVersion, benchmarkVersion: baseline.benchmark.benchmarkVersion, documents: embedded, queries });
  await writeJson(resolve(root, 'docs/embedding-verification.json'), report);
  // Promote only after vocabulary, parity, boundary, corpus, and query checks pass.
  await writeJson(resolve(root, 'config/embedding.local.json'), candidate);
  console.log(`Verified ${candidate.dimensions}-dimensional embeddings, ${candidate.maxInputTokens}-token input limit, and ${queries.length} queries.`);
  console.log('Embedding profile is ready. No Qdrant retrieval has run.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
