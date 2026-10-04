import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBaseline, loadValidators, validateBaseline, sourceSections, selectEvidence } from '../scripts/validateBaseline.js';

const validators = await loadValidators();

test('pinned corpus, real evidence selectors, and benchmark agree', async () => {
  assert.deepEqual(await validateBaseline(await loadBaseline(), validators), {
    documents: 8, evidence: 15, questions: 15, embeddingStatus: (await loadBaseline()).config.status,
  });
});

test('modified corpus hash is rejected', async () => {
  const baseline = await loadBaseline();
  baseline.manifest.documents[0].contentHash = '0'.repeat(64);
  await assert.rejects(validateBaseline(baseline, validators), /Hash mismatch/);
});

test('benchmark references cannot silently point to missing evidence', async () => {
  const baseline = await loadBaseline();
  baseline.benchmark.questions[0].relevantEvidence = ['DOES_NOT_EXIST'];
  await assert.rejects(validateBaseline(baseline, validators), /Unknown benchmark evidence/);
});

test('out-of-corpus questions cannot claim relevant evidence', async () => {
  const baseline = await loadBaseline();
  baseline.benchmark.questions.at(-1).relevantEvidence = ['S3_BUCKET_EXAMPLE'];
  await assert.rejects(validateBaseline(baseline, validators), /Benchmark:/);
});

test('ready embedding config requires model digest, context limit, and tokenizer revision', async () => {
  const { config } = await loadBaseline();
  config.status = 'ready';
  config.modelDigest = null;
  config.maxInputTokens = null;
  config.tokenizerRevision = null;
  assert.equal(validators.EmbeddingConfig(config), false);
  config.modelDigest = `sha256:${'a'.repeat(64)}`;
  config.maxInputTokens = 8192;
  config.tokenizerRevision = 'fixture-only-not-a-real-model';
  assert.equal(validators.EmbeddingConfig(config), true);
  config.truncate = true;
  assert.equal(validators.EmbeddingConfig(config), false);
});

test('source verification ignores headings in code and honors descendant boundaries', () => {
  const source = '---\ntitle: fixture\n---\n# Root\n## Example\nintro\n```hcl\n# Not a heading\nresource "x" "y" {}\n```\n### Child\nchild text\n## Other\nother text';
  assert.equal(sourceSections(source).sections.length, 4);
  const evidence = { evidenceId: 'FIXTURE', headingPath: ['Root', 'Example'], includeDescendants: false };
  assert.match(selectEvidence(source, evidence), /# Not a heading/);
  assert.doesNotMatch(selectEvidence(source, evidence), /child text/);
  assert.match(selectEvidence(source, { ...evidence, includeDescendants: true }), /child text/);
});

test('missing headings and unclosed source fences fail visibly', () => {
  assert.throws(() => selectEvidence('# Root\ntext', { evidenceId: 'BAD', headingPath: ['Missing'] }), /expected one exact heading/);
  assert.throws(() => sourceSections('# Root\n```hcl\ntext'), /Unclosed fenced/);
});

test('Chunk contract rejects arbitrary hashes as point IDs and blank content', () => {
  const chunk = {
    pointId: '27b58adb-35fd-5b27-9465-027ce0c0fd80', evidenceId: 'S3_BUCKET_EXAMPLE',
    documentId: 'terraform-aws-s3-bucket', headingPath: ['Resource: aws_s3_bucket'], chunkIndex: 0,
    sourceType: 'terraform', canonicalUrl: 'https://example.org/doc', sourceRevision: 'a'.repeat(40),
    chunkerVersion: '1.0.0', content: 'fixture', contentHash: 'b'.repeat(64),
    documentContentHash: 'c'.repeat(64), embeddingConfigId: 'd'.repeat(64),
  };
  assert.equal(validators.Chunk(chunk), true);
  assert.equal(validators.Chunk({ ...chunk, pointId: 'a'.repeat(64) }), false);
  assert.equal(validators.Chunk({ ...chunk, content: '  \n' }), false);
});
