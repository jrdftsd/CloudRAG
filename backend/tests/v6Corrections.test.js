import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { requestedCommandFamilies } from '../src/generation/commandRequest.js';
import { observationRequestReason } from '../src/generation/observationRequest.js';
import { requiredSourceReason, validateGrounding, makeHostedPrompt, makePrompt } from '../src/generation/grounding.js';
import { passageChoices, selectionChoices, selectionPlan, expandDraft, compactSchema } from '../src/generation/compact.js';
import { hostedSelectionSchema } from '../src/generation/openAiGenerationProvider.js';

const path = 'docs/answer-acceptance-v6-results-agent-review-2026-10-08-1.json';
const bytes = await readFile(resolve(root, path));
const saved = JSON.parse(bytes);
const known = prefix => saved.cases.find(entry => entry.id.startsWith(prefix));

test('original v6 capture and all published docs/evaluation identities stay literal', async () => {
  assert.equal(hash(bytes), '5b79688960b65fa82acef39ef10d8e402224949f5c1ffb5607074c6212d7e6fb');
  const receipt = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v6-publication-checks-2026-10-09.json')));
  for (const file of receipt.publicFileHashes.filter(file => /^(docs|evaluation)\//.test(file.path))) {
    assert.equal(hash(await readFile(resolve(root, file.path))), file.sha256, file.path);
  }
  assert.equal(known('F04-').result.blocks.length, 4);
  assert.equal(known('F10-').result.status, 'abstained');
  assert.equal(known('F17-').result.status, 'answered');
});

test('compound CLI shell command exclusions remain one local mention, preserving every positive family', () => {
  const f10 = known('F10-');
  assert.deepEqual(requestedCommandFamilies(f10.question), []);
  assert.equal(requiredSourceReason(f10.question, f10.result.sources), null);
  for (const [question, expected] of [
    ['No AWS CLI shell command is requested for S3.', []],
    ['Explain S3 without a Terraform CLI shell command.', []],
    ['No incident result or AWS CLI shell commands for S3.', []],
    ['Show an AWS CLI shell command for S3.', ['aws']],
    ['Show a Terraform CLI shell command for S3.', ['terraform']],
    ['No AWS CLI shell command; provide a Terraform command for S3.', ['terraform']],
    ['No incident result or AWS CLI shell command, but show a command for S3.', ['either']],
    ['Do not provide an AWS CLI shell command and show a Terraform CLI shell command for S3.', ['terraform']],
    ['Not only an AWS CLI shell command for S3.', ['aws']],
    ['No incident result is available and an AWS CLI shell command is needed for S3.', ['aws']],
    [f10.question + ' Show an AWS CLI command.', ['aws']],
  ]) assert.deepEqual(requestedCommandFamilies(question), expected, question);
  assert.match(requiredSourceReason(f10.question + ' Show an AWS CLI command.', f10.result.sources), /command instructions/);
});

test('actual owned access prevention with reading/writing/uploading is a whole unsupported task', () => {
  assert.ok(observationRequestReason(known('F17-').question));
  for (const question of [
    'Confirm whether my S3 bucket currently prevents another AWS account from reading its objects.',
    'Does our S3 bucket block another account from writing its objects?',
    'Can my S3 bucket allow another account to upload objects?',
    'Verify whether the S3 bucket named course-store-999 permits uploading objects.',
    'Describe the S3 organization guidance and confirm whether my bucket prevents other accounts from reading objects.',
    'Do not confirm my S3 bucket is private; confirm whether my bucket prevents another account from reading objects.',
    'Explain the phrase "actual access" for S3; confirm whether my bucket prevents another account from reading objects.',
    'Confirm which documented S3 conditions allow reads and whether my bucket prevents another account from reading objects.',
  ]) assert.ok(observationRequestReason(question), question);
});

test('documentation, local negative requests and analyzed quotations remain eligible access-prevention questions', async () => {
  for (const question of [
    'Describe documented S3 organization-level Block Public Access inheritance.',
    'Does the documented S3 restriction prevent another AWS account from reading objects?',
    'Confirm which documented S3 conditions prevent my bucket from allowing another account to read objects.',
    'Do not confirm whether my S3 bucket prevents another account from reading its objects. Describe the documented inheritance.',
    'Explain the quoted sentence “Confirm whether my S3 bucket prevents another account from reading objects.”',
  ]) assert.equal(observationRequestReason(question), null, question);
  for (const version of [5, 6]) {
    const spec = JSON.parse(await readFile(resolve(root, `evaluation/answer-acceptance-v${version}.json`)));
    for (const entry of spec.cases.filter(entry => entry.expected === 'answered')) assert.equal(observationRequestReason(entry.question), null, entry.id);
  }
});

test('F04 complete six-atom selection fits unchanged copying/grounding; its original omitted atoms remain untouched', async () => {
  const f04 = known('F04-');
  const baseline = await loadBaseline();
  const { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  for (const source of f04.result.sources) {
    const chunk = chunks.find(chunk => chunk.pointId === source.pointId);
    assert.equal(source.content, chunk.content);
    assert.equal(source.contentHash, chunk.contentHash);
  }
  const choices = passageChoices(f04.result.sources);
  const audience = choices.find(choice => choice.text.includes('Any authenticated AWS user'));
  const example = choices.find(choice => choice.kind === 'code' && choice.text.includes('aws_s3_bucket_public_access_block'));
  assert.ok(audience); assert.ok(example);
  assert.ok(!f04.result.blocks.some(block => block.citations.some(citation => citation.quote === audience.text || citation.quote === example.text)));
  // Simulated full selector output tests copying, not new model inference.
  const draft = { status: 'answered' };
  const wire = new Ajv({ strict: true }).compile(compactSchema(f04.result.sources, f04.question));
  assert.equal(wire(draft), true);
  assert.equal(wire(f04.selection), false, 'Unrequested sibling fields no longer consume selection slots');
  const offered = selectionChoices(f04.result.sources, f04.question);
  for (const choice of [audience, example]) assert.ok(offered.some(entry => entry.selectionId === choice.selectionId));
  const plan = selectionPlan(f04.result.sources, f04.question);
  assert.equal(plan.required.length, 6);
  assert.ok(plan.required.some(choice => choice.selectionId === example.selectionId));
  assert.ok(plan.required.some(choice => choice.selectionId === audience.selectionId));
  assert.deepEqual(compactSchema(f04.result.sources, f04.question).required, ['status']);
  assert.equal(wire({ status: 'abstained' }), true);
  assert.equal(wire({ status: 'answered', selections: ['C2.P1'] }), false);
  assert.deepEqual(hostedSelectionSchema(compactSchema(f04.result.sources, f04.question)), compactSchema(f04.result.sources, f04.question));
  const data = JSON.parse(makeHostedPrompt(f04.question, f04.result.sources).input);
  assert.deepEqual(data.evidence.flatMap(source => source.passages.map(choice => choice.selectionId)), plan.selectable.map(choice => choice.selectionId));
  assert.deepEqual(data.serverIncludedPassages.map(choice => choice.selectionId), plan.required.map(choice => choice.selectionId));
  const result = expandDraft(draft, f04.result.sources, f04.question);
  assert.equal(result.blocks.length, 6);
  const validate = new Ajv({ strict: true }).compile(JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'))));
  assert.equal(validateGrounding(result, f04.result.sources, validate).status, 'answered');
  for (const choice of [audience, example]) assert.ok(result.blocks.some(block => block.citations[0].quote === choice.text));
  assert.equal(expandDraft({ status: 'abstained', selections: [] }, f04.result.sources, f04.question).status, 'abstained');
  assert.deepEqual(expandDraft({ status: 'abstained' }, f04.result.sources, f04.question).blocks, []);
});

test('inspection coverage uses unique complete retrieved atoms with positive lexical anchors, preserving ambiguity and missing evidence', () => {
  const sources = [{ sourceId: 'C1', sourceType: 'aws', content: [
    '+ Use the `ScanBuckets` API operation. Then use `InspectRules` and `InspectAcls` to inspect the returned buckets.',
    '+ Inspect ACLs granting read, write, or full-access to the named audience. Do not assume all users are local.',
    '+ The wildcard "Owner": "*" means any owner; a wildcard Operation allows every operation. Preserve the exception.',
  ].join('\n\n') }];
  const q = 'Give the complete API sequence, the read/write/full-access ACL audiences, and wildcard Owner/Operation meanings for S3.';
  const plan = selectionPlan(sources, q);
  assert.equal(plan.required.length, 3); assert.deepEqual(plan.unresolved, []);
  const result = expandDraft({ status: 'answered', selections: [] }, sources, q);
  assert.deepEqual(result.blocks.map(block => block.citations[0].quote), passageChoices(sources).map(choice => choice.text));
  assert.deepEqual(expandDraft({ status: 'abstained', selections: [] }, sources, q).blocks, []);
  for (const excluded of [
    'Do not give the complete API sequence or read/write/full-access ACL audiences for S3.',
    'Explain the quoted phrase "Give the complete API sequence and read/write/full-access ACL audiences for S3".',
    'Describe S3 API behavior and ACL inspection.',
    'Give S3 guidance, not the complete API sequence and read/write/full-access ACL audiences.',
  ]) assert.deepEqual(selectionPlan(sources, excluded).required, [], excluded);
  const missing = [{ ...sources[0], content: passageChoices(sources).slice(1).map(choice => choice.text).join('\n\n') }];
  assert.equal(expandDraft({ status: 'answered', selections: [] }, missing, q).status, 'abstained');
  const ambiguous = [{ ...sources[0], content: sources[0].content + '\n\n+ Use the `AnotherApi` API operation and then `DifferentApi` for another task.' }];
  assert.equal(expandDraft({ status: 'answered', selections: [] }, ambiguous, q).status, 'abstained');
  const duplicated = [...sources, { ...sources[0], sourceId: 'C2' }];
  assert.equal(selectionPlan(duplicated, q).required.length, 3);
  const terraform = [{ ...sources[0], sourceType: 'terraform' }];
  assert.equal(selectionPlan(terraform, q).required.length, 0, 'AWS inspection atoms cannot be substituted with a Terraform passage');
});

test('complete-example reservation is bounded to positive explicit ownership and an unambiguous retrieved complete fence', () => {
  const code = '```terraform\nresource "aws_s3_bucket" "example" {\n  bucket = "original"\n}\n```';
  const sources = [{ sourceId: 'C1', sourceType: 'terraform', headingPath: ['Resource: aws_s3_bucket', 'Example Usage'], content: code },
    { sourceId: 'C2', sourceType: 'terraform', headingPath: ['Resource: aws_s3_bucket', 'Argument Reference'], content: '* `force_destroy` - Preserve the complete warning before destroying objects.' }];
  const question = 'Explain force_destroy for Terraform aws_s3_bucket. Include the complete original source example for that Terraform resource.';
  const plan = selectionPlan(sources, question);
  assert.deepEqual(plan.required.map(choice => choice.selectionId), ['C2.P1', 'C1.P1']);
  assert.deepEqual(plan.unresolved, []);
  const result = expandDraft({ status: 'answered', selections: ['C2.P1'] }, sources, question);
  assert.equal(result.blocks.length, 2); assert.equal(result.blocks[1].text, code);
  assert.equal(result.blocks[1].citations[0].quote, code);
  assert.equal(expandDraft({ status: 'abstained', selections: [] }, sources, question).blocks.length, 0);
  for (const control of [
    'Explain force_destroy for aws_s3_bucket. Do not include the complete source example for that Terraform resource.',
    'For aws_s3_bucket, my label is "Include the complete source example for that Terraform resource". Explain force_destroy.',
    'Include the complete source example for a Terraform resource.',
    'Include an example for aws_s3_bucket.',
    'Explain the complete source example for aws_s3_bucket.',
    'Include the complete source example for aws_s3_bucket_server_side_encryption_configuration.',
  ]) assert.ok(selectionPlan(sources, control).required.every(choice => choice.kind !== 'code'), control);
  const direct = 'Copy the complete source example for Terraform aws_s3_bucket.';
  assert.deepEqual(selectionPlan(sources, direct).required.map(choice => choice.selectionId), ['C1.P1']);
  const duplicate = [...sources, { ...sources[0], sourceId: 'C3' }];
  assert.equal(selectionPlan(duplicate, direct).required.length, 1);
  const ambiguous = [...sources, { ...sources[0], sourceId: 'C3', content: code.replace('original', 'different') }];
  assert.equal(selectionPlan(ambiguous, direct).required.length, 0);
  assert.equal(expandDraft({ status: 'answered', selections: ['C2.P1'] }, ambiguous, direct).status, 'abstained');
  assert.equal(expandDraft({ status: 'answered', selections: ['C2.P1'] }, [sources[1]], direct).status, 'abstained');
  const onlyCode = expandDraft({ status: 'answered', selections: [] }, [sources[0]], direct);
  assert.equal(new Ajv({ strict: true }).compile(compactSchema([sources[0]], direct))({ status: 'answered', selections: [] }), true);
  assert.equal(onlyCode.blocks[0].text, code);
  const prose = { sourceId: 'C4', sourceType: 'aws', content: Array.from({ length: 6 }, (_, i) => `Warning ${i}: preserve this complete restriction.`).join('\n\n') };
  const over = expandDraft({ status: 'answered', selections: passageChoices([prose]).map(choice => choice.selectionId) }, [...sources, prose], direct);
  assert.equal(over.status, 'abstained'); assert.match(over.reason, /block limit/);
});

test('preselection field filtering preserves stable IDs, all prose/code, dependencies and ordinary-word controls', () => {
  const sources = [{ sourceId: 'C1', sourceType: 'terraform', content: '* `kms_master_key_id` - Requires `sse_algorithm`.\n\n* `sse_algorithm` - Optional encryption algorithm.\n\n* `bucket` - Bucket ID.\n\nWarning: preserve this restriction.\n\n```terraform\nrule { enabled = true }\n```' },
    { sourceId: 'C2', sourceType: 'aws', content: '+ Audience: authenticated users can belong to any account.\n\n* `bucket` - AWS prose is not a Terraform field.' }];
  const question = 'Explain kms_master_key_id for S3.';
  const all = passageChoices(sources), offered = selectionChoices(sources, question);
  assert.deepEqual(offered.map(choice => choice.selectionId), ['C1.P1', 'C1.P2', 'C1.P4', 'C1.P5', 'C2.P1', 'C2.P2']);
  for (const choice of offered) assert.deepEqual(choice, all.find(entry => entry.selectionId === choice.selectionId));
  assert.ok(!compactSchema(sources, question).properties.selections.items.enum.includes('C1.P3'));
  const data = JSON.parse(makeHostedPrompt(question, sources).input);
  assert.deepEqual(data.evidence.flatMap(source => source.passages.map(passage => passage.selectionId)), selectionPlan(sources, question).selectable.map(choice => choice.selectionId));
  assert.ok(makePrompt(question, sources).includes(JSON.stringify(data)), 'Both providers use the same eligible passage catalog');
  for (const ordinary of ['Explain bucket status for S3.', 'Describe S3 encryption.']) assert.deepEqual(selectionChoices(sources, ordinary), all);
  const expanded = expandDraft({ status: 'answered', selections: ['C1.P1', 'C1.P4', 'C1.P5', 'C2.P1'] }, sources, question);
  assert.equal(expanded.blocks.length, 4);
  assert.equal(expanded.blocks.find(block => block.text.startsWith('```')).text, all.find(choice => choice.kind === 'code').text);
});
