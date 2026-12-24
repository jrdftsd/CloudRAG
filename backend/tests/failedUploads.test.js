import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { createAnswerService } from '../src/generation/service.js';

const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
for (const evidence of baseline.registry.evidence) {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
}
const UPLOADS = 'S3_LIFECYCLE_ABORT_MULTIPART', ABORTS = '* `days_after_initiation` - (Optional) Number of days after which Amazon S3 aborts an incomplete multipart upload.';

// The real service with the pinned passages; only the network and search are replaced.
// search lists passages as "EVIDENCE_ID#chunk", best first.
async function respond(t, question, search) {
  const previousKey = process.env.OPENAI_API_KEY, model = 'gpt-4.1-mini-2025-04-14';
  process.env.OPENAI_API_KEY = 'test-only-placeholder';
  t.after(() => { if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey; });
  let input = null;
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).endsWith(`/models/${model}`)) return Response.json({ id: model });
    input = JSON.parse(JSON.parse(options.body).input);
    return Response.json({ model, status: 'completed', usage: { input_tokens: 10, output_tokens: 5 },
      output: [{ content: [{ type: 'output_text', text: '{"status":"abstained","selections":[]}' }] }] });
  });
  const raw = search.map((name, index) => {
    const chunk = chunks.find(entry => `${entry.evidenceId}#${entry.chunkIndex}` === name);
    assert.ok(chunk, `${name} is not indexed`);
    return { id: chunk.pointId, score: 0.7 - index / 100, payload: chunk };
  });
  const ctx = { baseline, chunks, expected: { datasetId: 'dataset', embeddingConfigId: 'profile' }, provider: { embedQuery: async () => [1] },
    store: { query: async () => raw,
      queryDocument: async (_vector, _profile, documentId, limit, { pointIds } = {}) => chunks
        .filter(chunk => chunk.documentId === documentId && (!pointIds || pointIds.includes(chunk.pointId))).slice(0, limit).map(chunk => ({ id: chunk.pointId, score: 0.5, payload: chunk })) } };
  const answers = await createAnswerService({ generationConfigPath: 'config/generation.openai.json', retrievalRuntime: {
    context: async () => ctx, assertReady: async () => {}, withCollectionLock: callback => callback() } });
  const result = await answers.answer(question);
  fetchMock.mock.restore();
  return { result, offered: input && [...input.evidence.flatMap(entry => entry.passages), ...input.serverIncludedPassages ?? []].map(passage => passage.text) };
}

// The top five for these came from the real embedding model on 2026-12-24.
const BIG = 'big uploads that failed halfway are still costing us money in our bucket. how do i clean them up?';
const DYING = 'my multi-gig upload keeps dying and leaves pieces behind in the bucket. can terraform delete the pieces?';
const PILING = 'failed multipart uploads are piling up in our bucket and costing us money. how do i get a lifecycle rule to clean up the unfinished ones';
const KNOWN = [
  [BIG, [`${UPLOADS}#0`, 'AWS_S3_VERSIONING_RECOVERY#0', 'S3_PUBLIC_ACCESS_CONFIG#1', 'S3_BUCKET_ARGUMENTS#2', 'S3_BUCKET_ARGUMENTS#5']],
  [DYING, ['S3_BUCKET_ARGUMENTS#2', 'S3_BUCKET_ARGUMENTS#4', `${UPLOADS}#0`, 'S3_BUCKET_ARGUMENTS#6', 'S3_BUCKET_ARGUMENTS#0']],
  [PILING, [`${UPLOADS}#0`, 'AWS_S3_VERSIONING_LIFECYCLE#0', 'S3_LIFECYCLE_EXPIRATION#0', 'S3_LIFECYCLE_NONCURRENT#0', 'S3_BUCKET_ARGUMENTS#2']],
];

test('the setting for unfinished uploads is indexed as one passage under its own heading', () => {
  const found = chunks.filter(chunk => chunk.evidenceId === UPLOADS);
  assert.equal(found.length, 1);
  assert.ok(found[0].content.includes(ABORTS));
  assert.equal(found[0].headingPath.at(-1), '`abort_incomplete_multipart_upload` Block');
});

test('the three known questions about failed uploads offer that passage to the model', async t => {
  for (const [question, search] of KNOWN) assert.ok((await respond(t, question, search)).offered?.includes(ABORTS), question);
});

const NOT_COVERED = 'The retrieved documentation does not cover multipart uploads.';
const FOUND = [`${UPLOADS}#0`, 'S3_BUCKET_ARGUMENTS#2'];

test('that passage does not answer other questions about multipart uploads', async t => {
  for (const question of ['what part size should I use for S3 multipart uploads?', 'how do I speed up multipart uploads to my S3 bucket?',
    'how can I resume a failed multipart upload to S3?', 'what is the maximum number of parts in an S3 multipart upload?',
    'how do I list the incomplete multipart uploads in my bucket?', 'are S3 multipart uploads encrypted by default?',
    'How do I create a multipart upload to S3 in Terraform?', 'Why did my S3 multipart upload fail after two days?', 'How much does a multipart upload to S3 cost?',
    'We already delete old files with lifecycle rules. What part size should I use for multipart uploads to S3?',
    'What part size should I use for S3 multipart uploads? Also, how do I delete old versions?',
    'How do I resume a failed S3 multipart upload without deleting the parts?', 'I do not want to remove the parts. How do I resume an S3 multipart upload?']) {
    const { result, offered } = await respond(t, question, FOUND);
    assert.equal(result.reason, NOT_COVERED, question); assert.equal(offered, null, question);
  }
});

test('questions about ending or limiting unfinished multipart uploads reach the model', async t => {
  for (const question of ['how do I automatically remove incomplete multipart uploads from an S3 bucket after a week?', 'Can S3 abort a multipart upload that never finished?',
    'How do I get rid of abandoned multi-part uploads in my S3 bucket?', 'Show me an S3 lifecycle rule for multipart uploads.',
    'Which Terraform argument handles incomplete multipart uploads in S3?', 'How long can an unfinished multipart upload stay in my S3 bucket?',
    'How do I stop paying for incomplete multipart uploads in S3?', 'Failed multipart uploads keep filling up our S3 bucket. Is there a setting for them?',
    'Incomplete multipart uploads are costing us a lot in S3. What can we do about them in Terraform?', 'How do I prune unfinished multipart uploads in S3?',
    'Why am I being charged for incomplete multipart uploads in S3 and how do I stop it?', 'Can I wipe S3 multipart uploads that were never completed?'])
    assert.ok((await respond(t, question, FOUND)).offered?.includes(ABORTS), question);
});

test('ending unfinished multipart uploads is still declined when no passage covers it', async t => {
  const { result, offered } = await respond(t, PILING, ['S3_LIFECYCLE_EXPIRATION#0', 'S3_LIFECYCLE_NONCURRENT#0']);
  assert.equal(result.reason, NOT_COVERED); assert.equal(offered, null);
});
