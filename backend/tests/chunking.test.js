import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline, loadValidators } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { evidenceSections, markdownBlocks, sourceSections } from '../src/chunking/markdown.js';
import { uuidV5, hash, profileFingerprint } from '../src/chunking/identity.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';

const { countTokens, revision } = await loadTokenCounter();
const baseline = await loadBaseline();
const validators = await loadValidators();
const config = { ...baseline.config, maxInputTokens: 256 };
function fixture(body, extra = {}) {
  const markdown = `---\ntitle: fixture\n---\n# Resource: fixture\n## Example\n\n${body}\n`;
  return {
    markdown,
    document: { documentId: 'fixture-document', contentHash: hash(markdown), sourceType: 'terraform', canonicalUrl: 'https://example.org/fixture', sourceRevision: 'a'.repeat(40) },
    evidence: { evidenceId: 'FIXTURE_EXAMPLE', documentId: 'fixture-document', headingPath: ['Resource: fixture', 'Example'], includeDescendants: false },
    embeddingConfig: config, countTokens, preferredTokens: 64, ...extra,
  };
}

test('UUIDv5 matches the RFC namespace test vector', () => {
  assert.equal(uuidV5('www.widgets.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'), '21f7f8de-8051-5b89-8680-0195ef798b6a');
});

test('token counter includes special tokens and does not truncate long input', () => {
  assert.equal(countTokens('hello world'), 4);
  assert.ok(countTokens('hello '.repeat(9000)) > 8192);
  assert.equal(revision, baseline.config.tokenizerRevision);
});

test('all pinned evidence becomes valid, bounded, repeatable chunks with intact code', async () => {
  let total = 0;
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find((item) => item.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    const input = { markdown, document, evidence, embeddingConfig: baseline.config, countTokens };
    const chunks = chunkEvidence(input);
    assert.deepEqual(chunks, chunkEvidence(input));
    for (const [index, chunk] of chunks.entries()) {
      assert.equal(validators.Chunk(chunk), true, JSON.stringify(validators.Chunk.errors));
      assert.equal(chunk.chunkIndex, index);
      assert.equal(chunk.contentHash, hash(chunk.content));
      assert.equal(chunk.embeddingConfigId, profileFingerprint(baseline.config));
      assert.ok(countTokens(baseline.config.documentPrefix + chunk.content) <= baseline.config.maxInputTokens);
      assert.doesNotMatch(chunk.content, /^---\nsubcategory:/);
    }
    for (const section of evidenceSections(markdown, evidence)) {
      const blocks = markdownBlocks(section.content);
      for (const block of blocks.filter((item) => item.kind === 'code')) {
        assert.equal(chunks.filter((chunk) => chunk.content.includes(block.text)).length, 1, `Code changed or duplicated in ${evidence.evidenceId}`);
      }
    }
    total += chunks.length;
  }
  assert.ok(total >= baseline.registry.evidence.length);
});

test('large prose splits without losing words, casing, Unicode, or punctuation', () => {
  const body = 'Keep Café objects. Use aws_s3_bucket_versioning; e.g. version 1.2.3! '.repeat(70).trim();
  const input = fixture(body);
  const chunks = chunkEvidence(input);
  assert.ok(chunks.length > 1);
  const prefix = '# Resource: fixture\n## Example\n\n';
  const rebuilt = chunks.map((chunk) => chunk.content.slice(prefix.length)).join(' ');
  assert.equal(rebuilt.replace(/\s/g, ''), body.replace(/\s/g, ''));
  for (const chunk of chunks) assert.ok(countTokens(config.documentPrefix + chunk.content) <= input.preferredTokens);
});

test('fenced code may exceed preferred size but must remain whole under hard limit', () => {
  const code = `\`\`\`hcl\n${'  value = "example"\n'.repeat(15)}\`\`\``;
  const input = fixture(`Before the code.\n\n${code}\n\nAfter the code.`);
  const chunks = chunkEvidence(input);
  const codeChunk = chunks.find((chunk) => chunk.content.includes(code));
  assert.ok(codeChunk);
  assert.ok(countTokens(config.documentPrefix + codeChunk.content) > input.preferredTokens);
  assert.ok(countTokens(config.documentPrefix + codeChunk.content) <= config.maxInputTokens);
});

test('over-limit fenced code fails with source/evidence identity and emits no split code', () => {
  const input = fixture(`\`\`\`hcl\n${'value = "example"\n'.repeat(100)}\`\`\``);
  assert.throws(() => chunkEvidence(input), (error) => error.code === 'CODE_BLOCK_TOO_LARGE' && error.documentId === 'fixture-document' && error.evidenceId === 'FIXTURE_EXAMPLE');
});

test('descendant headings retain actual depth, fences ignore shorter and mismatched closers', () => {
  const body = 'intro\n\n#### Nested\n\n~~~~hcl\n## not a heading\n~~~\n```\n~~~~\n\nchild prose';
  const input = fixture(body);
  input.evidence.includeDescendants = true;
  const chunks = chunkEvidence(input);
  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks[1].headingPath, ['Resource: fixture', 'Example', 'Nested']);
  assert.match(chunks[1].content, /^# Resource: fixture\n## Example\n#### Nested\n/);
  assert.match(chunks[1].content, /~~~~hcl\n## not a heading\n~~~\n```\n~~~~/);
  assert.equal(sourceSections(input.markdown).sections.length, 3);
});

test('source updates change chunk identity; LF normalization preserves reproducibility', () => {
  const first = chunkEvidence(fixture('original'))[0];
  const changed = chunkEvidence(fixture('changed'))[0];
  assert.notEqual(first.pointId, changed.pointId);
  const input = fixture('original');
  input.markdown = input.markdown.replaceAll('\n', '\r\n');
  input.document.contentHash = hash(input.markdown);
  const crlf = chunkEvidence(input)[0];
  assert.equal(crlf.pointId, first.pointId);
  assert.notEqual(crlf.documentContentHash, first.documentContentHash);
});

test('empty evidence, changed source, missing counters, and invalid limits fail visibly', () => {
  assert.throws(() => chunkEvidence(fixture('   ')), /empty selected evidence/);
  const changed = fixture('some text');
  changed.markdown += 'unrecorded change';
  assert.throws(() => chunkEvidence(changed), (error) => error.code === 'DOCUMENT_HASH_MISMATCH');
  assert.throws(() => chunkEvidence(fixture('text', { countTokens: undefined })), (error) => error.code === 'TOKENIZER_REQUIRED');
  assert.throws(() => chunkEvidence(fixture('text', { preferredTokens: 300 })), (error) => error.code === 'INVALID_TOKEN_LIMIT');
  assert.throws(() => chunkEvidence(fixture('text', { countTokens: () => Number.NaN })), (error) => error.code === 'INVALID_TOKEN_COUNT');
});

test('scoped evidence excludes the next recommendation', () => {
  const input = fixture('**First**\n\nretain this\n\n**Next**\n\nexclude this');
  input.evidence.startText = '**First**';
  input.evidence.endText = '**Next**';
  const chunks = chunkEvidence(input);
  assert.match(chunks[0].content, /retain this/);
  assert.doesNotMatch(chunks[0].content, /exclude this/);
});
