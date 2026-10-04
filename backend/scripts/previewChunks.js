import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadBaseline, loadValidators, validateBaseline, root } from './validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { profileFingerprint } from '../src/chunking/identity.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';

try {
  const baseline = await loadBaseline();
  const validators = await loadValidators();
  await validateBaseline(baseline, validators);
  const { countTokens, revision } = await loadTokenCounter();
  if (baseline.config.tokenizerRevision !== revision) throw new Error('Embedding profile and tokenizer revisions differ');
  const documents = new Map(baseline.manifest.documents.map((document) => [document.documentId, document]));
  const markdown = new Map();
  for (const document of documents.values()) markdown.set(document.documentId, await readFile(resolve(root, document.localPath), 'utf8'));
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const generated = chunkEvidence({ markdown: markdown.get(evidence.documentId), document: documents.get(evidence.documentId), evidence, embeddingConfig: baseline.config, countTokens });
    for (const chunk of generated) {
      if (!validators.Chunk(chunk)) throw new Error(`Invalid Chunk ${chunk.pointId}: ${JSON.stringify(validators.Chunk.errors)}`);
      chunks.push(chunk);
    }
  }
  if (new Set(chunks.map((chunk) => chunk.pointId)).size !== chunks.length) throw new Error('Duplicate point IDs');
  const counts = chunks.map((chunk) => countTokens(baseline.config.documentPrefix + chunk.content));
  const report = {
    mode: 'offline-preview', indexable: false,
    note: baseline.config.status === 'ready'
      ? 'Offline diagnostic preview with a ready embedding profile. No Qdrant writes or retrieval evaluation.'
      : 'Draft preview. Actual runtime model compatibility is not verified; do not index.',
    corpusVersion: baseline.manifest.corpusVersion, embeddingProfile: baseline.config,
    embeddingConfigId: profileFingerprint(baseline.config), preferredTokens: 512,
    summary: { documents: documents.size, evidence: baseline.registry.evidence.length, chunks: chunks.length, maximumInputTokens: Math.max(...counts) },
    chunks,
  };
  const output = resolve(root, 'data/generated/chunks-preview.json');
  await mkdir(resolve(root, 'data/generated'), { recursive: true });
  // Complete all generation and validation before replacing the last preview.
  const temp = `${output}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  await rename(temp, output);
  console.log(`Generated ${chunks.length} validated chunks across ${report.summary.evidence} evidence labels.`);
  console.log(`Largest complete embedding input: ${report.summary.maximumInputTokens} tokens; preview cap: ${baseline.config.maxInputTokens}.`);
  console.log(`Offline preview (${baseline.config.status}; not indexed): ${output}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
