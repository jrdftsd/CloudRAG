import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));

export async function loadBaseline() {
  return {
    manifest: await json('data/corpus-manifest.json'),
    registry: await json('data/evidence-registry.json'),
    config: await json('config/embedding.local.json'),
    benchmark: await json('evaluation/s3-retrieval.json'),
  };
}

export async function loadValidators() {
  const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false });
  addFormats(ajv);
  const validators = {};
  for (const name of ['Document', 'Evidence', 'Chunk', 'EmbeddingConfig', 'Benchmark', 'GeneratedAnswer', 'VersioningReviewRequest', 'VersioningReviewReport', 'PublicAccessReviewRequest', 'PublicAccessReviewReport', 'RetentionReviewRequest', 'RetentionReviewReport']) {
    validators[name] = ajv.compile(await json(`backend/schemas/${name}.schema.json`));
  }
  return validators;
}

export { sourceSections, selectEvidence } from '../src/chunking/markdown.js';
import { selectEvidence } from '../src/chunking/markdown.js';

export async function validateBaseline(baseline, validators = undefined) {
  validators ??= await loadValidators();
  const check = (name, value) => {
    if (!validators[name](value)) throw new Error(`${name}: ${JSON.stringify(validators[name].errors)}`);
  };
  const { manifest, registry, config, benchmark } = baseline;
  check('EmbeddingConfig', config);
  check('Benchmark', benchmark);
  if (manifest.corpusVersion !== registry.corpusVersion || manifest.corpusVersion !== benchmark.corpusVersion) throw new Error('Corpus versions do not match');
  if (manifest.documents.length !== 8) throw new Error('Expected eight pinned source documents');
  const documents = new Map();
  const paths = new Set();
  for (const document of manifest.documents) {
    check('Document', document);
    if (documents.has(document.documentId)) throw new Error(`Duplicate document: ${document.documentId}`);
    if (paths.has(document.localPath)) throw new Error(`Duplicate source path: ${document.localPath}`);
    paths.add(document.localPath);
    const bytes = await readFile(resolve(root, document.localPath));
    if (hash(bytes) !== document.contentHash) throw new Error(`Hash mismatch: ${document.documentId}`);
    if (document.revisionType === 'content-snapshot' && document.sourceRevision !== `sha256:${document.contentHash}`) throw new Error(`Snapshot revision mismatch: ${document.documentId}`);
    if (document.revisionType === 'git-commit' && !document.downloadUrl.includes(`/${document.sourceRevision}/`)) throw new Error(`Download URL is not pinned: ${document.documentId}`);
    documents.set(document.documentId, bytes.toString('utf8'));
  }
  const labels = new Set();
  for (const evidence of registry.evidence) {
    check('Evidence', evidence);
    if (labels.has(evidence.evidenceId)) throw new Error(`Duplicate evidence: ${evidence.evidenceId}`);
    labels.add(evidence.evidenceId);
    if (!documents.has(evidence.documentId)) throw new Error(`Unknown document: ${evidence.documentId}`);
    selectEvidence(documents.get(evidence.documentId), evidence);
  }
  const ids = new Set();
  const categories = new Set();
  for (const question of benchmark.questions) {
    if (ids.has(question.id)) throw new Error(`Duplicate question: ${question.id}`);
    ids.add(question.id);
    categories.add(question.category);
    for (const label of question.relevantEvidence) {
      if (!labels.has(label)) throw new Error(`Unknown benchmark evidence: ${label}`);
    }
    if (question.category === 'cross-section' && question.relevantEvidence.length < 2) throw new Error(`Cross-section question needs multiple evidence labels: ${question.id}`);
  }
  if (categories.size !== 4) throw new Error('Benchmark must cover all four question classes');
  return { documents: documents.size, evidence: labels.size, questions: ids.size, embeddingStatus: config.status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const summary = await validateBaseline(await loadBaseline());
    console.log(`Validated ${summary.documents} pinned documents, ${summary.evidence} evidence labels, and ${summary.questions} questions.`);
    console.log(`Embedding configuration: ${summary.embeddingStatus}; this offline check does not execute retrieval.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
