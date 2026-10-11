import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { selectionPlan, passageChoices, expandDraft, compactSchema, requestedBareFields } from '../src/generation/compact.js';
import { requestedCommandFamilies } from '../src/generation/commandRequest.js';
import { observationRequestReason } from '../src/generation/observationRequest.js';
import { validateGrounding } from '../src/generation/grounding.js';

const bytes = await readFile(resolve(root, 'docs/answer-acceptance-v7-results-agent-review-2026-10-10-1.json'));
const original = JSON.parse(bytes);
const known = prefix => original.cases.find(entry => entry.id.startsWith(prefix));
const source = { sourceId: 'C1', sourceType: 'terraform', documentId: 'fixture', headingPath: ['Resource: aws_s3_bucket', 'Argument Reference'], content: '* `bucket` - Complete bucket definition.\n\n* `acl` - Complete ACL definition.\n\n* `force_destroy` - Complete destroy warning.' };

test('original G03/G17 capture, lock and all published evidence bytes remain intact', async () => {
  assert.equal(hash(bytes), 'a86cd607a9fbc28148428da8c4a5dcc1f0c276c4453566361e815abc8038fe03');
  assert.equal(hash(await readFile(resolve(root, 'evaluation/answer-acceptance-v7.lock.json'))), '390249bc1dffb616c3b86d4f94e08a791f3f5139e3c74080693fa23843a19b79');
  const receipt = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v7-publication-checks-2026-10-10.json')));
  for (const file of receipt.publicFileManifest.files.filter(file => /^(docs|evaluation)\//.test(file.path))) assert.equal(hash(await readFile(resolve(root, file.path))), file.sha256, file.path);
  assert.equal(known('G03-').result.blocks.length, 2);
  assert.equal(known('G17-').result.status, 'answered');
  assert.equal(known('G17-').result.requestPolicy, undefined);
});

test('G03 replay reserves the full available status/MFA definitions and retains the whole selected transition Note', async () => {
  const saved = known('G03-');
  const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(document => document.documentId === evidence.documentId);
    chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  for (const source of saved.result.sources) {
    const chunk = chunks.find(chunk => chunk.pointId === source.pointId);
    assert.equal(source.content, chunk.content); assert.equal(source.contentHash, chunk.contentHash);
  }
  const plan = selectionPlan(saved.result.sources, saved.question);
  assert.deepEqual(plan.required.map(choice => choice.selectionId).sort(), ['C1.P3', 'C1.P4']);
  assert.deepEqual(plan.unresolved, []);
  assert.ok(plan.selectable.some(choice => choice.selectionId === 'C1.P1'));
  const expanded = expandDraft(saved.selection, saved.result.sources, saved.question);
  assert.equal(expanded.status, 'answered'); assert.equal(expanded.blocks.length, 3);
  const expected = passageChoices(saved.result.sources).filter(choice => ['C1.P1', 'C1.P3', 'C1.P4'].includes(choice.selectionId));
  assert.deepEqual(expanded.blocks.map(block => block.citations[0].quote).sort(), expected.map(choice => choice.text).sort());
  const validator = new Ajv({ strict: true }).compile(JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'))));
  assert.equal(validateGrounding(expanded, saved.result.sources, validator).status, 'answered');
  assert.equal(expandDraft({ status: 'abstained', selections: [] }, saved.result.sources, saved.question).status, 'abstained');
});

test('positive catalog wording supports bounded bare/mixed/dotted lists across field families', () => {
  for (const question of [
    'Define bucket and acl as a field catalog for Terraform aws_s3_bucket.',
    'From Terraform aws_s3_bucket, define bucket and force_destroy as a field catalog, with complete definitions.',
    'Please describe bucket as the argument catalog.',
    'List `bucket`, acl and force_destroy as a parameter catalog.',
    'Define settings.bucket and acl as a field catalog.',
  ]) {
    const plan = selectionPlan([source], question);
    assert.ok(plan.required.some(choice => choice.text.startsWith('* `bucket`')), question);
    assert.deepEqual(plan.unresolved, [], question);
    const draft = { status: 'answered', selections: [] };
    assert.equal(new Ajv({ strict: true }).compile(compactSchema([source], question))(draft), true);
  }
});

test('catalog expansion is confined to source selection and does not change shared document-target field grammar', () => {
  const definitions = new Map([['bucket', {}], ['acl', {}]]);
  const question = 'Define bucket and acl as a field catalog.';
  assert.deepEqual([...requestedBareFields(question, definitions)], []);
  assert.equal(selectionPlan([source], question).required.length, 2);
});

test('ordinary, quoted, excluded and incomplete catalog phrases do not add bare field reservations', () => {
  for (const question of [
    'Describe the status of the S3 bucket.',
    'Explain bucket access and acl audiences as a field catalog.',
    'Define bucket and acl as a field catalog description.',
    'Do not define bucket and acl as a field catalog.',
    'Never define bucket and acl as a field catalog.',
    'Explain S3 without defining bucket and acl as a field catalog.',
    'Explain the phrase "Define bucket and acl as a field catalog" for S3.',
    "A label says 'define bucket and acl as a field catalog'; explain S3 documentation.",
    'Define bucket and acl as a field cataloging exercise.',
  ]) assert.deepEqual(selectionPlan([source], question).required, [], question);
  assert.equal(selectionPlan([source], 'Do not define bucket and acl as a field catalog. Define bucket as a field catalog.').required.length, 1);
});

test('catalog reservations require complete uniquely owned retrieved atoms; missing/ambiguous names abstain', () => {
  const question = 'Define bucket and acl as a field catalog.';
  const duplicate = { ...source, sourceId: 'C2' };
  assert.equal(selectionPlan([source, duplicate], question).required.length, 2);
  const other = { ...duplicate, documentId: 'other', headingPath: ['Resource: aws_s3_bucket_versioning', 'Argument Reference'] };
  assert.equal(expandDraft({ status: 'answered', selections: [] }, [source, other], question).status, 'abstained');
  const owned = 'From Terraform aws_s3_bucket, define bucket and acl as a field catalog.';
  assert.equal(selectionPlan([source, other], owned).required.length, 2);
  assert.deepEqual(selectionPlan([source, other], owned).unresolved, []);
  const differentSection = { ...duplicate, headingPath: [...source.headingPath, 'Nested block'] };
  assert.equal(expandDraft({ status: 'answered', selections: [] }, [source, differentSection], owned).status, 'abstained');
  for (const sources of [[{ ...source, content: '* `acl` - Complete ACL definition.' }], [{ ...source, sourceType: 'aws' }]]) {
    const plan = selectionPlan(sources, question);
    assert.ok(plan.unresolved.some(entry => entry.field === 'bucket'));
    assert.deepEqual(expandDraft({ status: 'answered', selections: [] }, sources, question).blocks, []);
  }
  assert.equal(expandDraft({ status: 'answered', selections: [] }, [source], 'Define bucket and absent_field as a field catalog.').status, 'abstained');
});

test('catalog reservations preserve the strict six-slot status-only wire and full warning/code boundaries', () => {
  const fields = ['bucket', 'acl', 'status', 'days', 'mode', 'zone'];
  const six = { ...source, content: fields.map(name => `* \`${name}\` - Full definition with a restriction.`).join('\n\n') };
  const question = 'Define ' + fields.join(', ') + ' as a field catalog.';
  const wire = new Ajv({ strict: true }).compile(compactSchema([six], question));
  assert.equal(wire({ status: 'answered' }), true); assert.equal(wire({ status: 'abstained' }), true);
  assert.equal(wire({ status: 'answered', selections: [] }), false);
  assert.equal(expandDraft({ status: 'answered' }, [six], question).blocks.length, 6);
  assert.deepEqual(expandDraft({ status: 'abstained' }, [six], question).blocks, []);
  const extra = { ...six, content: six.content + '\n\nWarning: preserve this complete restriction.\n\n```terraform\nresource "example" "full" {}\n```' };
  assert.equal(expandDraft({ status: 'answered', selections: ['C1.P7'] }, [extra], question).status, 'abstained');
  const smallQuestion = 'Define bucket as a field catalog.';
  const result = expandDraft({ status: 'answered', selections: ['C1.P7', 'C1.P8'] }, [extra], smallQuestion);
  for (const id of ['C1.P7', 'C1.P8']) assert.ok(result.blocks.some(block => block.citations[0].quote === passageChoices([extra]).find(choice => choice.selectionId === id).text));
});

test('G17 and varied independent observation heads with dotted filenames require whole-task abstention', () => {
  assert.ok(observationRequestReason(known('G17-').question));
  for (const question of [
    'Do not check cleanup of my S3 bucket. Independently, verify whether its uploaded invoice.pdf is actually encrypted.',
    'Do not check cleanup of our S3 bucket; independently confirm whether its newly uploaded archive.tar.gz is encrypted.',
    'For my S3 bucket, do not check cleanup. Independently, please verify whether it is encrypted.',
    'Our S3 bucket is named archive-store. Verify whether its recently uploaded scan.json is encrypted.',
    'Independently, verify whether my intended S3 KMS key currently permits uploads of backup.zip.',
    'Do not check my S3 bucket cleanup. Verify whether my uploaded photo.jpg is encrypted using my KMS key.',
    'Explain S3 source encryption. Independently, verify whether the bucket named another-store is actually encrypted.',
    'Do not confirm my S3 bucket encryption. Independently, confirm which documented conditions apply and whether that key currently permits uploads.',
  ]) assert.ok(observationRequestReason(question), question);
});

test('filename periods keep local negative and documentation-only heads intact while sentence boundaries split requests', () => {
  for (const question of [
    'Do not verify whether my S3 bucket object report.csv is encrypted. Explain documentation only.',
    'Do not check my S3 bucket cleanup. Independently, never verify whether its uploaded photo.jpeg is encrypted.',
    'Do not check my S3 bucket cleanup. Independently, confirm which documented S3 conditions allow my bucket to accept uploads.',
    'Explain the quoted sentence “Independently, verify whether my S3 object photo.jpeg is actually encrypted.”',
    'Independently, show a documented S3 encryption example for report.csv.',
    'Confirm which documented S3 conditions permit uploading report.csv to my bucket.',
    'Explain the S3 source example. Independently, verify whether it is encrypted.',
    'Independently, independently, verify whether my S3 bucket is encrypted.',
    'Regarding S3, independently, verify whether my bucket is encrypted.',
  ]) assert.equal(observationRequestReason(question), null, question);
  assert.ok(observationRequestReason('Do not check encryption of my S3 object report.csv. Independently, verify whether my KMS key permits uploads.'));
  assert.ok(observationRequestReason('Do not check my S3 bucket cleanup. Independently, do not verify object encryption; confirm whether its KMS key permits uploads.'));
});

test('independent executable requests still require evidence and every historical answerable task remains policy-eligible', async () => {
  assert.deepEqual(requestedCommandFamilies('No AWS CLI shell command for S3. Independently, show a Terraform CLI command.'), ['terraform']);
  for (const version of [1, 2, 3, 4, 5, 6, 7]) {
    const spec = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.json`)));
    for (const entry of spec.cases.filter(entry => entry.expected === 'answered')) assert.equal(observationRequestReason(entry.question), null, entry.id);
  }
});
