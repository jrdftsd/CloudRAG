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
      return (options.pointIds ?? fetchedIds[documentId] ?? []).slice(0, limit).map((id) => points.get(id));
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
  assert.equal(input.calls.length, 2);
  assert.equal(input.calls[0].vector, input.vector);
  assert.equal(input.calls[0].profile, 'ready-profile');
  assert.equal(input.calls[0].limit, 1);
  assert.deepEqual(input.calls[0].options.pointIds, ['bucket-required']);
  assert.equal(input.calls[1].limit, 2);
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

test('exact heading and distant field targets reach context before similarity-only points without changing raw rankings', async () => {
  const originalFence = '```terraform\nresource "aws_s3_bucket" "sample" {\n  tags = { Name = "Original" }\n}\n```';
  const example = { ...chunk('example', 0, originalFence), evidenceId: 'EXAMPLE', headingPath: [documents[0].heading, 'Example Usage', 'Whole Original Setup'] };
  const input = fixture([
    chunk('raw', 0, '* `first_name` - First naming definition.'),
    chunk('distant', 0, '* `tags` - Complete map definition with matching-key precedence.', 5),
    example,
    chunk('semantic', 0, '* `other_name` - Unrequested definition.', 2),
  ], ['raw'], { [documents[0].documentId]: ['raw', 'semantic'] });
  const rawBefore = structuredClone(input.rawPoints);
  const question = 'For aws_s3_bucket, compare first_name and tags arguments. Reproduce the entire Whole Original Setup example.';
  const result = await retrieveAnswerContext({ ...input, question });
  assert.deepEqual(input.rawPoints, rawBefore);
  assert.equal(result.points.find((point) => point.id === 'raw'), input.rawPoints[0]);
  assert.deepEqual(result.diagnostics.targetedQueries[0].pointIds, ['distant', 'example']);
  assert.equal(result.points.find((point) => point.id === 'example').payload.content, originalFence);
  assert.ok(result.points.findIndex((point) => point.id === 'example') < result.points.findIndex((point) => point.id === 'semantic') || !result.points.some((point) => point.id === 'semantic'));
  assert.equal(input.calls[1].limit, 1);
  assert.ok(result.diagnostics.requestedAtoms.every((atom) => !atom.omittedPointIds.length));
  const sources = result.points.map((point, index) => ({ sourceId: `C${index + 1}`, ...point.payload }));
  const codeChoice = passageChoices(sources).find((choice) => choice.kind === 'code');
  const answer = expandDraft({ status: 'answered', selections: [codeChoice.selectionId] }, sources, question);
  assert.equal(answer.blocks.find((block) => block.text.startsWith('```')).text, originalFence);
  assert.equal(answer.blocks.length, 3);
});

test('target reservations preserve two-document three-point and four-addition caps with at most nine candidates', async () => {
  const raw = Array.from({ length: 5 }, (_, index) => chunk(`raw-${index}`, 3, 'A complete raw AWS paragraph.', index));
  const targetChunks = [0, 1, 2].flatMap((documentIndex) => [0, 1].map((index) => chunk(`target-${documentIndex}-${index}`, documentIndex, `* \`field_${documentIndex}_${index}\` - Complete requested field.`, index)));
  const input = fixture([...raw, ...targetChunks], raw.map((point) => point.pointId), {});
  const question = 'For aws_s3_bucket, compare field_0_0 and field_0_1. For aws_s3_bucket_public_access_block, compare field_1_0 and field_1_1. For aws_s3_bucket_versioning, compare field_2_0 and field_2_1.';
  const result = await retrieveAnswerContext({ ...input, question });
  assert.equal(result.points.length, 9);
  assert.equal(result.diagnostics.addedPointIds.length, 4);
  assert.equal(result.diagnostics.targetedQueries.length, 2);
  for (const request of result.diagnostics.requestedDocuments.filter((request) => request.selected)) assert.equal(input.calls.filter((call) => call.documentId === request.documentId).reduce((count, call) => count + call.limit, 0), 3);
  assert.ok(result.diagnostics.omittedSupplements.filter((entry) => entry.reason === 'document-cap').length === 2);
  assert.deepEqual(result.diagnostics.sourceOrigins.slice(0, 4).map((entry) => entry.reason), Array(4).fill('requested-indexed-atom'));
});

test('a fourth requested point from one document is disclosed and never fetched around the per-document cap', async () => {
  const input = fixture([chunk('raw', 3), ...Array.from({ length: 4 }, (_, index) => chunk(`field-${index}`, 0, `* \`field_${index}\` - Complete definition.`, index))], ['raw'], {});
  const result = await retrieveAnswerContext({ ...input, question: 'For aws_s3_bucket, explain field_0, field_1, field_2 and field_3 arguments.' });
  assert.equal(input.calls.length, 1);
  assert.equal(input.calls[0].limit, 3);
  assert.deepEqual(result.diagnostics.omittedSupplements, [{ pointId: 'field-3', documentId: documents[0].documentId, reason: 'document-point-cap' }]);
  assert.deepEqual(result.diagnostics.requestedAtoms.at(-1).omittedPointIds, ['field-3']);
});

test('targeted queries fail visibly on missing extraneous duplicate or changed ready points', async () => {
  const make = () => fixture([chunk('raw', 3), chunk('one', 0, '* `first_name` - Complete first field.'), chunk('two', 0, '* `second_name` - Complete second field.', 1), chunk('extra', 0, '* `extra_name` - Complete unrequested field.', 2)], ['raw'], {});
  const question = 'For aws_s3_bucket, compare first_name and second_name arguments.';
  for (const change of [
    (points) => points.slice(0, 1),
    (points, input) => [points[0], input.points.get('extra')],
    (points) => [points[0], points[0]],
    (points) => [{ ...points[0], payload: { ...points[0].payload, content: 'Drifted bytes.' } }, points[1]],
    (points) => [{ ...points[0], score: Number.NaN }, points[1]],
  ]) {
    const input = make();
    input.ctx.store.queryDocument = async (_vector, _profile, _document, _limit, options) => change(options.pointIds.map((id) => input.points.get(id)), input);
    await assert.rejects(retrieveAnswerContext({ ...input, question }), /missing requested|unexpected point|duplicate points|validated ready corpus|invalid retrieval score/);
  }
});

test('caller cancellation during a targeted query releases neither supplements nor context', async () => {
  const input = fixture([chunk('raw', 3), chunk('target', 0, '* `field_name` - Complete requested field.')], ['raw'], {});
  const controller = new AbortController(), reason = new DOMException('Stopped target lookup', 'AbortError');
  let calls = 0;
  input.ctx.store.queryDocument = async (_vector, _profile, _document, _limit, options) => {
    calls++; assert.equal(options.signal, controller.signal); assert.deepEqual(options.pointIds, ['target']); controller.abort(reason); return [input.points.get('target')];
  };
  await assert.rejects(retrieveAnswerContext({ ...input, question: 'For aws_s3_bucket, define field_name.', signal: controller.signal }), (error) => error === reason);
  assert.equal(calls, 1);
  const tooMany = fixture(Array.from({ length: 6 }, (_, index) => chunk(`raw-${index}`, 3)), Array.from({ length: 6 }, (_, index) => `raw-${index}`), {});
  await assert.rejects(retrieveAnswerContext({ ...tooMany, question: 'For aws_s3_bucket, define field_name.' }), /raw query exceeded/);
});
