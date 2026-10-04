import test from 'node:test';
import assert from 'node:assert/strict';
import { retrieveAnswerContext, ANSWER_CONTEXT_PROTOCOL } from '../src/generation/answerContext.js';
import { expandDraft, passageChoices } from '../src/generation/compact.js';

const documents = [
  { documentId: 'terraform-aws-s3-bucket', sourceType: 'terraform', heading: 'Resource: aws_s3_bucket' },
  { documentId: 'terraform-aws-s3-bucket-public-access-block', sourceType: 'terraform', heading: 'Resource: aws_s3_bucket_public_access_block' },
  { documentId: 'terraform-aws-s3-bucket-versioning', sourceType: 'terraform', heading: 'Resource: aws_s3_bucket_versioning' },
  { documentId: 'aws-s3-data-protection', sourceType: 'aws', heading: 'Data protection in Amazon S3' },
  { documentId: 'aws-s3-security', sourceType: 'aws', heading: 'Security best practices for Amazon S3' },
  { documentId: 'aws-s3-versioning', sourceType: 'aws', heading: 'Retaining multiple versions of objects with S3 Versioning' },
];

function chunk(id, documentIndex, content = 'A complete documentation paragraph.', chunkIndex = 0) {
  const document = documents[documentIndex];
  return { pointId: id, documentId: document.documentId, sourceType: document.sourceType, headingPath: [document.heading, 'Argument Reference'], evidenceId: `SECTION_${documentIndex}`, chunkIndex, content, embeddingConfigId: 'ready-profile' };
}

function fixture(chunks, rawIds, fetchedIds) {
  const points = new Map(chunks.map((payload, index) => [payload.pointId, { id: payload.pointId, score: 0.9 - index / 100, payload }]));
  const calls = [];
  const ctx = {
    chunks, baseline: { manifest: { documents } }, expected: { embeddingConfigId: 'ready-profile' },
    store: { queryDocument: async (vector, profile, documentId, limit, options) => {
      calls.push({ vector, profile, documentId, limit, options });
      return (fetchedIds[documentId] ?? []).map((id) => points.get(id));
    } },
  };
  const vector = [0.5, 0.5];
  return { ctx, points, calls, vector, rawPoints: rawIds.map((id) => points.get(id)) };
}

test('answer context retrieves missing named-resource fields, prioritizes their document, and preserves raw objects', async () => {
  const input = fixture([
    chunk('bucket-optional', 0, '* `bucket` - (Optional) Bucket name.'),
    chunk('skip', 1, '* `skip_destroy` - (Optional) Retain the configuration and remove its state entry.', 1),
    chunk('bucket-required', 1, '* `bucket` - (Required) Bucket to which the configuration applies.'),
  ], ['bucket-optional', 'skip'], { 'terraform-aws-s3-bucket-public-access-block': ['skip', 'bucket-required'] });
  const originalRaw = [...input.rawPoints];
  const result = await retrieveAnswerContext({ ...input, question: 'For Terraform aws_s3_bucket_public_access_block, explain bucket and skip_destroy arguments.' });
  assert.deepEqual(result.points.map((point) => point.id), ['skip', 'bucket-required', 'bucket-optional']);
  assert.equal(result.points[0], originalRaw[1]);
  assert.equal(result.points[2], originalRaw[0]);
  assert.deepEqual(input.rawPoints, originalRaw);
  assert.deepEqual(result.diagnostics.addedPointIds, ['bucket-required']);
  assert.deepEqual(result.diagnostics.sourceOrigins.map((source) => source.origin), ['raw', 'supplement', 'raw']);
  assert.equal(input.calls.length, 1);
  assert.equal(input.calls[0].vector, input.vector);
  assert.equal(input.calls[0].profile, 'ready-profile');
  assert.equal(input.calls[0].limit, 3);
  const sources = result.points.map((point, index) => ({ sourceId: `C${index + 1}`, ...point.payload }));
  const skip = passageChoices(sources).find((choice) => choice.text.startsWith('* `skip_destroy`'));
  const expanded = expandDraft({ status: 'answered', selections: [skip.selectionId] }, sources, 'For Terraform aws_s3_bucket_public_access_block, explain bucket and skip_destroy arguments.');
  assert.equal(expanded.status, 'answered');
  assert.equal(expanded.blocks.length, 2);
  assert.ok(expanded.blocks.some((block) => block.text.includes('`bucket` - (Required)')));
  assert.ok(expanded.blocks.every((block) => !block.text.includes('Bucket name.')));
});

test('AWS document titles and multiword identifiers route explicit normalized topic requests', async () => {
  const input = fixture([
    chunk('data-first', 3, 'The first data-protection paragraph.'),
    chunk('data-read', 3, 'The complete documented version-read rule.', 1),
    chunk('security', 4),
  ], ['security'], { 'aws-s3-data-protection': ['data-read', 'data-first'] });
  const result = await retrieveAnswerContext({ ...input, question: 'Use pinned AWS S3 data-protection guidance for object requests.' });
  assert.deepEqual(result.points.map((point) => point.id), ['data-read', 'data-first', 'security']);
  assert.equal(result.diagnostics.requestedDocuments[0].alias, 'data protection');
  assert.equal(result.diagnostics.requestedDocuments[0].reason, 'explicit-aws-document-topic');
  assert.deepEqual(result.diagnostics.queries[0].rankings, ['data-read', 'data-first'].map((id) => ({ pointId: id, score: input.points.get(id).score, evidenceId: 'SECTION_3' })));
  assert.equal(result.diagnostics.protocol, ANSWER_CONTEXT_PROTOCOL);
  const titleRequest = await retrieveAnswerContext({ ...input, question: 'Use Security best practices for Amazon S3.' });
  assert.equal(titleRequest.diagnostics.requestedDocuments[0].documentId, 'aws-s3-security');
});

test('routing excludes ordinary nouns, partial topics, unsupported resource prefixes, and non-AWS framing', async () => {
  const input = fixture([chunk('raw', 0), chunk('data', 3), chunk('security', 4)], ['raw'], {});
  for (const question of [
    'What does bucket versioning do?',
    'AWS S3 security and protected data are important.',
    'Explain aws_s3_bucket_public_access_block_extra and myaws_s3_bucket.',
    'Explain Terraform data protection mechanisms.',
    'AWS S3 metadata protection is a topic.',
  ]) {
    const result = await retrieveAnswerContext({ ...input, question });
    assert.deepEqual(result.points, input.rawPoints);
    assert.deepEqual(result.diagnostics.requestedDocuments, []);
  }
  assert.equal(input.calls.length, 0);
});

test('literal AWS root titles retain internal S3 words while one-word topic mentions stay unexpanded', async () => {
  const input = fixture([chunk('raw', 0), chunk('versioning', 5)], ['raw'], { 'aws-s3-versioning': ['versioning'] });
  const result = await retrieveAnswerContext({ ...input, question: 'Use the AWS guidance titled Retaining multiple versions of objects with S3 Versioning.' });
  assert.deepEqual(result.points.map(point => point.id), ['versioning', 'raw']);
  assert.equal(result.diagnostics.requestedDocuments[0].documentId, 'aws-s3-versioning');
  assert.equal(result.diagnostics.requestedDocuments[0].alias, 'retaining multiple versions of objects with s3 versioning');
  const generic = await retrieveAnswerContext({ ...input, question: 'What is AWS S3 versioning?' });
  assert.deepEqual(generic.points, input.rawPoints);
  assert.deepEqual(generic.diagnostics.requestedDocuments, []);
});

test('document and supplemental-point caps are fixed and omissions remain inspectable', async () => {
  const chunks = [chunk('raw', 3), ...[0, 1, 2].flatMap((documentIndex) => [0, 1, 2].map((index) => chunk(`doc-${documentIndex}-${index}`, documentIndex, 'A complete documentation paragraph.', index)))];
  const input = fixture(chunks, ['raw'], Object.fromEntries([0, 1, 2].map((index) => [documents[index].documentId, [0, 1, 2].map((part) => `doc-${index}-${part}`)])));
  const result = await retrieveAnswerContext({ ...input, question: 'Compare aws_s3_bucket_versioning, aws_s3_bucket_public_access_block, and aws_s3_bucket.' });
  assert.deepEqual(input.calls.map((call) => call.documentId), [documents[2].documentId, documents[1].documentId]);
  assert.deepEqual(result.diagnostics.caps, { documents: 2, pointsPerDocument: 3, newPoints: 4 });
  assert.equal(result.diagnostics.addedPointIds.length, 4);
  assert.equal(result.points.length, 5);
  assert.deepEqual(result.diagnostics.omittedSupplementPointIds, ['doc-1-1', 'doc-1-2']);
  assert.equal(result.diagnostics.requestedDocuments[2].selected, false);
  assert.equal(result.diagnostics.omittedSupplements[0].reason, 'supplement-point-cap');
});

test('deduplication retains the original raw retrieval score and object', async () => {
  const input = fixture([chunk('raw', 1), chunk('new', 1)], ['raw', 'raw'], {});
  input.ctx.store.queryDocument = async () => [{ ...input.points.get('raw'), score: 0.25 }, input.points.get('new'), input.points.get('new')];
  const result = await retrieveAnswerContext({ ...input, question: 'Explain `aws_s3_bucket_public_access_block`.' });
  assert.equal(result.points.length, 2);
  assert.equal(result.points[0], input.rawPoints[0]);
  assert.equal(result.points[0].score, input.rawPoints[0].score);
  assert.equal(result.diagnostics.queries[0].rankings[0].score, 0.25);
  assert.deepEqual(result.diagnostics.addedPointIds, ['new']);
});

test('raw and supplemental payload drift, wrong document, unknown IDs and invalid scores fail visibly', async () => {
  const make = () => fixture([chunk('raw', 0), chunk('supplement', 1)], ['raw'], {});
  const question = 'Explain aws_s3_bucket_public_access_block.';
  const badRaw = make(); badRaw.rawPoints = [{ ...badRaw.rawPoints[0], payload: { ...badRaw.rawPoints[0].payload, content: 'Changed bytes.' } }];
  await assert.rejects(retrieveAnswerContext({ ...badRaw, question }), /validated ready corpus/);
  for (const changed of [
    (point) => ({ ...point, payload: { ...point.payload, embeddingConfigId: 'wrong-profile' } }),
    (point) => ({ ...point, id: 'unknown' }),
    (point) => ({ ...point, score: Number.NaN }),
  ]) {
    const input = make(); input.ctx.store.queryDocument = async () => [changed(input.points.get('supplement'))];
    await assert.rejects(retrieveAnswerContext({ ...input, question }), /validated ready corpus|invalid retrieval score/);
  }
  const wrongDocument = make(); wrongDocument.ctx.store.queryDocument = async () => [wrongDocument.points.get('raw')];
  await assert.rejects(retrieveAnswerContext({ ...wrongDocument, question }), /different document/);
  const overLimit = make(); overLimit.ctx.store.queryDocument = async () => Array(4).fill(overLimit.points.get('supplement'));
  await assert.rejects(retrieveAnswerContext({ ...overLimit, question }), /point limit/);
});

test('aborted retrieval cannot query or release supplemented context, and signal reaches the store', async () => {
  const input = fixture([chunk('raw', 1)], ['raw'], {});
  const controller = new AbortController(); controller.abort();
  await assert.rejects(retrieveAnswerContext({ ...input, question: 'Explain aws_s3_bucket_public_access_block.', signal: controller.signal }), (error) => error.name === 'AbortError');
  assert.equal(input.calls.length, 0);
  const running = new AbortController();
  input.ctx.store.queryDocument = async (_vector, _profile, _document, _limit, options) => {
    assert.equal(options.signal, running.signal); running.abort(); return input.rawPoints;
  };
  await assert.rejects(retrieveAnswerContext({ ...input, question: 'Explain aws_s3_bucket_public_access_block.', signal: running.signal }), (error) => error.name === 'AbortError');
});
