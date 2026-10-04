import { readFile, mkdir, writeFile, rename, open, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { loadBaseline, loadValidators, validateBaseline, root } from '../../scripts/validateBaseline.js';
import { hash, profileFingerprint } from '../chunking/identity.js';
import { loadTokenCounter } from '../chunking/tokenizer.js';
import { chunkEvidence } from '../chunking/chunkMarkdown.js';
import { OllamaEmbeddingProvider } from '../embeddings/ollamaEmbeddingProvider.js';
import { QdrantStore } from './qdrant.js';

export async function saveJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temp, path);
}
export async function withCollectionLock(callback, lockPath = resolve(root, 'data/generated/collections/operation.lock')) {
  await mkdir(dirname(lockPath), { recursive: true });
  let handle;
  try { handle = await open(lockPath, 'wx'); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('Another collection operation owns the lock. If a previous process crashed, verify it has stopped before removing operation.lock.'); throw error; }
  try { await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })); return await callback(); }
  finally { await handle.close(); await unlink(lockPath); }
}

export async function context() {
  const baseline = await loadBaseline();
  const validators = await loadValidators();
  await validateBaseline(baseline, validators);
  if (baseline.config.status !== 'ready') throw new Error('Embedding profile is not ready');
  const { countTokens, revision } = await loadTokenCounter();
  const provider = new OllamaEmbeddingProvider({ config: baseline.config, countTokens, tokenizerRevision: revision, baseUrl: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434' });
  await provider.verify();
  const store = new QdrantStore({ url: process.env.QDRANT_URL ?? 'http://127.0.0.1:6333', collection: process.env.QDRANT_COLLECTION ?? 'cloudrag-local' });
  const embeddingConfigId = profileFingerprint(baseline.config);
  const datasetId = hash(JSON.stringify({ manifest: baseline.manifest, registry: baseline.registry, preferredTokens: 512 }));
  const profilePath = resolve(root, `data/generated/collections/${store.collection}.json`);
  const expected = { collection: store.collection, url: store.url, profile: baseline.config, embeddingConfigId, datasetId, corpusVersion: baseline.manifest.corpusVersion };
  let stored;
  try { stored = JSON.parse(await readFile(profilePath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (stored && (stored.embeddingConfigId !== embeddingConfigId || stored.url !== store.url || stored.collection !== store.collection || profileFingerprint(stored.profile) !== embeddingConfigId)) throw new Error('Durable collection profile mismatch; use a new collection for a different model');
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find((entry) => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    for (const chunk of chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens })) {
      if (!validators.Chunk(chunk)) throw new Error(`Invalid chunk ${chunk.pointId}`);
      chunks.push(chunk);
    }
  }
  return { baseline, provider, store, expected, stored, profilePath, chunks };
}

export async function assertReady(ctx) {
  if (!ctx.stored || ctx.stored.status !== 'ready' || ctx.stored.datasetId !== ctx.expected.datasetId) throw new Error('Collection is not ready for this corpus; complete ingestion first');
  await ctx.store.ensureCollection(ctx.baseline.config, false);
  const points = await ctx.store.scroll();
  const expectedChunks = new Map(ctx.chunks.map((chunk) => [chunk.pointId, chunk]));
  if (points.length !== expectedChunks.size) throw new Error('Collection point count differs from the corpus');
  for (const point of points) {
    const expected = expectedChunks.get(point.id);
    if (!expected || JSON.stringify(point.payload) !== JSON.stringify(expected)) {
      // Payload key ordering is not part of identity: compare every exact field.
      if (!expected || Object.keys(point.payload ?? {}).length !== Object.keys(expected).length || Object.entries(expected).some(([key, value]) => JSON.stringify(point.payload[key]) !== JSON.stringify(value))) throw new Error('Stale or incompatible collection payload; re-ingest before searching');
    }
  }
}
