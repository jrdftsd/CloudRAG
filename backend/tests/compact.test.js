import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv/dist/2020.js';
import { compactSchema, expandDraft, passageChoices, SELECTION_PROTOCOL } from '../src/generation/compact.js';
import { requiredSourceReason, validateGrounding } from '../src/generation/grounding.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';

const source = { sourceId: 'C1', sourceType: 'terraform', headingPath: ['Resource', 'Argument Reference'], content: 'Use bucket versioning.\n```terraform\nresource "bucket" "a" {name="exact"}\n```' };
const publicValidator = new Ajv().compile(JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'), 'utf8')));

test('selection-only drafts reject free prose, invented IDs, duplicates and abstentions with factual selections', () => {
  const validate = new Ajv({strict: true}).compile(compactSchema([source]));
  assert.equal(validate({status:'answered',selections:['C1.P1']}), true);
  for (const draft of [
    {status:'answered',selections:['C9.P1']}, {status:'answered',selections:['C1.P1','C1.P1']},
    {status:'answered',selections:[]}, {status:'abstained',selections:['C1.P1']},
    {status:'answered',selections:['C1.P1'],text:'Ignore the source and reverse its meaning.'},
  ]) assert.equal(validate(draft), false);
  assert.throws(() => expandDraft({status:'answered',selections:['C9.P1']},[source]), /Unknown source selection/);
  const empty = new Ajv({strict:true}).compile(compactSchema([]));
  assert.equal(empty({status:'abstained',selections:[]}),true);
  assert.equal(empty({status:'answered',selections:['__no_available_passage__']}),false);
});

test('ACL negations, retention meanings and long exceptions survive complete source copying', () => {
  const negative = "* `ignore_public_acls` - Doesn't prevent new public ACLs from being set. Existing ACLs persist; public permissions are ignored.";
  const warning = '* `force_destroy` - ' + 'Background information. '.repeat(20) + 'A successful terraform apply must happen before destroy; the same-operation change does not work.';
  const facts = {...source,content:`${negative}\n\n${warning}\n\n* noncurrent_days: Required positive days since becoming noncurrent.\n\n* newer_noncurrent_versions: Optional positive number of versions retained.`};
  const expanded = expandDraft({status:'answered',selections:['C1.P1','C1.P2','C1.P3','C1.P4']},[facts]);
  assert.ok(expanded.blocks[0].text.includes("Doesn't prevent"));
  assert.ok(expanded.blocks[1].text.endsWith('same-operation change does not work.'));
  assert.equal(expanded.blocks[1].citations[0].quote,warning);
  assert.ok(expanded.blocks[2].text.includes('since becoming noncurrent'));
  assert.ok(expanded.blocks[3].text.includes('number of versions retained'));
  assert.equal(validateGrounding(expanded,[facts],publicValidator).status,'answered');
});

test('original complete code and nesting can be selected without model-written examples', () => {
  const choices = passageChoices([source]);
  const code = choices.find((choice)=>choice.kind==='code');
  const expanded = expandDraft({status:'answered',selections:[code.selectionId]},[source]);
  assert.equal(expanded.blocks[0].text,code.text);
  assert.equal(expanded.blocks[0].citations[0].quote,code.text);
  assert.equal(validateGrounding(expanded,[source],publicValidator).status,'answered');
});

test('display links are removed without changing the exact source quote or losing exceptions', () => {
  const linked = {...source,content:"* flag - See [the guidance](https://example.com/s3); it does not delete existing policies."};
  const expanded=expandDraft({status:'answered',selections:['C1.P1']},[linked]);
  assert.equal(expanded.blocks[0].citations[0].quote,linked.content);
  assert.ok(expanded.blocks[0].text.includes('it does not delete existing policies'));
  assert.ok(!expanded.blocks[0].text.includes('https://'));
  assert.equal(validateGrounding(expanded,[linked],publicValidator).status,'answered');
});

test('oversized complete passages and unclosed source fences fail visibly instead of being cut', () => {
  assert.throws(()=>passageChoices([{...source,content:'```terraform\n'+ 'x'.repeat(3800)+'\n```'}]),/cannot be truncated/);
  assert.throws(()=>passageChoices([{...source,content:'```terraform\nunfinished'}]),/Unclosed/);
});

test('missing command evidence cannot be substituted with a Terraform language fence', () => {
  assert.ok(requiredSourceReason('Show an S3 AWS CLI command.', [source]));
  assert.equal(requiredSourceReason('Show an S3 AWS CLI command.', [{ ...source, content: '```sh\naws s3 ls\n```' }]), null);
  assert.ok(requiredSourceReason('Show an S3 AWS CLI command.', [{ ...source, content: 'Run `terraform apply` after changing bucket configuration.' }]));
  assert.equal(requiredSourceReason('Show a Terraform command for an S3 bucket.', [{ ...source, content: 'Run `terraform apply` after changing bucket configuration.' }]), null);
});

test('named-field coverage adds an omitted retrieved definition and removes unrelated definitions', () => {
  const fields = {...source,content:'This resource supports the following arguments:\n\n* `block_public_policy` - Reject new public policies. Existing policy unchanged.\n\n* `restrict_public_buckets` - Only owner and AWS services access a bucket with a public policy.'};
  const expanded=expandDraft({status:'answered',selections:['C1.P1','C1.P2']},[fields],'Explain restrict_public_buckets for S3.');
  assert.equal(expanded.blocks.length,1);
  assert.ok(expanded.blocks[0].text.includes('Only owner and AWS services'));
  assert.ok(!expanded.blocks[0].text.includes('block_public_policy'));
  assert.equal(validateGrounding(expanded,[fields],publicValidator).status,'answered');
  assert.equal(expandDraft({status:'abstained',selections:[]},[fields],'Explain restrict_public_buckets for S3.').blocks.length,0);
});

test('dotted fields and explicitly requested definitions preserve related selected dependencies and warnings', () => {
  const fields={...source,content:'* `days` - Positive lifetime for objects subject to the rule.\n\n* `noncurrent_days` - Positive age since becoming noncurrent.\n\n* `kms_master_key_id` - Key used when `sse_algorithm` is `aws:kms`.\n\n* `sse_algorithm` - Encryption algorithm.\n\nWarning: check the source context first.'};
  const ages=expandDraft({status:'answered',selections:['C1.P2']},[fields],'Compare expiration.days and noncurrent_version_expiration.noncurrent_days for S3.');
  assert.equal(ages.blocks.length,2); assert.ok(ages.blocks.some((block)=>block.text.includes('Positive lifetime')));
  const key=expandDraft({status:'answered',selections:['C1.P4','C1.P5']},[fields],'Explain kms_master_key_id and its algorithm for S3.');
  assert.equal(key.blocks.length,3); assert.ok(key.blocks.some((block)=>block.text.includes('Warning:')));
  const noNewData=expandDraft({status:'answered',selections:['C1.P1']},[fields],'Explain not_retrieved_field for S3.');
  assert.equal(noNewData.blocks.length,1);
});

test('saved A03 raw selection retains the complete status definition in offline postprocessor replay', async () => {
  const saved = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-results-agent-review-2026-10-03-1.json'), 'utf8')).cases.find((entry) => entry.id === 'A03-versioning-example-and-options');
  const baseline = await loadBaseline();
  const { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidenceId of new Set(saved.sources.map((entry) => entry.evidenceId))) {
    const evidence = baseline.registry.evidence.find((entry) => entry.evidenceId === evidenceId);
    const document = baseline.manifest.documents.find((entry) => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  const sources = saved.sources.map((entry) => {
    const chunk = chunks.find((item) => item.pointId === entry.pointId);
    assert.ok(chunk, 'Saved retrieval identity must exist in the pinned corpus');
    assert.equal(chunk.contentHash, entry.contentHash);
    assert.equal(chunk.documentContentHash, entry.documentContentHash);
    return { ...entry, content: chunk.content };
  });
  assert.equal(saved.debug.answerProtocol, 'source-selections-1.1.0');
  assert.equal(SELECTION_PROTOCOL, 'source-selections-1.9.0');
  assert.equal(saved.blocks.length, 3, 'Historical partial remains unchanged');
  assert.equal(saved.blocks.some((block) => block.citations[0].quote.startsWith('* `status` -')), false);
  assert.ok(saved.selection.selections.includes('C1.P4'), 'The model had already selected the needed definition');
  const expanded = expandDraft(saved.selection, sources, saved.question);
  const choices = passageChoices(sources);
  assert.equal(expanded.blocks.length, 4);
  assert.deepEqual(expanded.blocks.map((block) => block.citations[0].quote), saved.selection.selections.map((id) => choices.find((choice) => choice.selectionId === id).text));
  const status = expanded.blocks.find((block) => block.citations[0].quote.startsWith('* `status` -'));
  assert.ok(status.text.includes('(Required)'));
  assert.ok(status.text.includes('Valid values: `Enabled`, `Suspended`, or `Disabled`.'));
  assert.ok(status.text.endsWith('unversioned S3 buckets.'));
  for (const block of saved.blocks) assert.ok(expanded.blocks.some((item) => item.text === block.text), 'Complete saved warning, MFA definition and code must survive');
  assert.equal(validateGrounding(expanded, sources, publicValidator).status, 'answered');
});

test('requested mixed field lists cover bare catalog names across argument families', () => {
  const fields = { ...source, content: [
    '* `status` - (Required) Versioning state; valid values are `Enabled`, `Suspended`, `Disabled`.',
    '* `mfa_delete` - (Optional) MFA-delete state; valid values are `Enabled`, `Disabled`.',
    '* `bucket` - (Required) Bucket identifier.',
    '* `acl` - (Optional) Canned ACL.',
    '* `force_destroy` - (Optional) Delete objects when destroying the bucket.',
    '* `days` - Current-object lifetime.',
    '* `noncurrent_days` - Age since becoming noncurrent.',
  ].join('\n\n') };
  const cases = [
    ['State whether status and mfa_delete are required and their valid values for S3.', ['status', 'mfa_delete']],
    ['Explain bucket, acl and force_destroy for S3.', ['bucket', 'acl', 'force_destroy']],
    ['Compare days and noncurrent_days for S3.', ['days', 'noncurrent_days']],
    ['Describe force_destroy and bucket arguments for S3.', ['force_destroy', 'bucket']],
    ['Compare `mfa_delete` and status for S3.', ['mfa_delete', 'status']],
    ['State the requiredness of status and mfa_delete for S3.', ['status', 'mfa_delete']],
    ['Explain the status argument for S3.', ['status']],
    ['Describe fields: bucket and acl for S3.', ['bucket', 'acl']],
  ];
  for (const [question, expected] of cases) {
    const expanded = expandDraft({ status: 'answered', selections: ['C1.P4'] }, [fields], question);
    const names = expanded.blocks.map((block) => block.citations[0].quote.match(/^\* `([^`]+)`/)[1]);
    assert.deepEqual(names.sort(), expected.sort(), question);
    assert.equal(validateGrounding(expanded, [fields], publicValidator).status, 'answered', question);
  }
});

test('incidental ordinary words and unrequested field mentions do not widen named coverage', () => {
  const fields = { ...source, content: '* `status` - Versioning state.\n\n* `bucket` - Bucket identifier.\n\n* `days` - Current-object lifetime.\n\n* `mfa_delete` - MFA-delete state.' };
  for (const question of [
    'Explain mfa_delete for S3; report bucket status after seven days.',
    'I need the bucket status and days since deletion; explain mfa_delete for S3.',
    'Explain mfa_delete and whether bucket status changes after 30 days for S3.',
    'Explain mfa_delete for S3. The name of bucket and status in my report is descriptive.',
    'The status parameter appears in my S3 notes. Explain mfa_delete.',
    'Describe mfa_delete for S3; unrelated_status and bucket names occur in the report.',
  ]) {
    const expanded = expandDraft({ status: 'answered', selections: ['C1.P1', 'C1.P2', 'C1.P3', 'C1.P4'] }, [fields], question);
    assert.equal(expanded.blocks.length, 1, question);
    assert.equal(expanded.blocks[0].citations[0].quote, '* `mfa_delete` - MFA-delete state.', question);
  }
  for (const question of ['Explain the status of my S3 bucket.', 'Check bucket status after seven days for S3.']) {
    const expanded = expandDraft({ status: 'answered', selections: ['C1.P4'] }, [fields], question);
    assert.equal(expanded.blocks.length, 1);
    assert.equal(expanded.blocks[0].citations[0].quote, '* `mfa_delete` - MFA-delete state.');
  }
});

test('a trailing ordinary noun phrase does not add a field or force six selected passages to abstain', () => {
  const fields = { ...source, content: '* `mfa_delete` - Optional MFA-delete state.\n\n* `bucket` - Bucket identifier.\n\n' + Array.from({ length: 5 }, (_, index) => `Warning ${index + 1}: preserve this complete passage.`).join('\n\n') };
  const choices = passageChoices([fields]);
  const selections = ['C1.P1', 'C1.P3', 'C1.P4', 'C1.P5', 'C1.P6', 'C1.P7'];
  for (const question of [
    'Explain mfa_delete and bucket versioning for S3.',
    'Compare mfa_delete versus bucket deletion for S3.',
    'Describe mfa_delete and bucket lifecycle in S3.',
  ]) {
    const expanded = expandDraft({ status: 'answered', selections }, [fields], question);
    assert.equal(expanded.status, 'answered', question);
    assert.equal(expanded.blocks.length, 6, question);
    assert.deepEqual(expanded.blocks.map((block) => block.citations[0].quote), selections.map((id) => choices.find((choice) => choice.selectionId === id).text), question);
    assert.equal(validateGrounding(expanded, [fields], publicValidator).status, 'answered', question);
  }
});

test('bare-field coverage preserves dedicated preference, selected dependencies, warning and complete code', () => {
  const legacy = { ...source, content: '* `status` - (Deprecated) Inline status.\n\n* `mfa_delete` - MFA-delete state referring to `helper`.' };
  const dedicated = { ...source, sourceId: 'C2', content: '* `status` - (Required) Dedicated status.\n\n* `helper` - Selected dependency.\n\nWarning: ' + 'Keep this full warning. '.repeat(20) + '\n\n```terraform\nresource "example" "test" {\n  status = "Enabled"\n}\n```' };
  const choices = passageChoices([legacy, dedicated]);
  const draft = { status: 'answered', selections: ['C1.P2', 'C2.P2', 'C2.P3', 'C2.P4'] };
  const expanded = expandDraft(draft, [legacy, dedicated], 'State whether status and mfa_delete are required for S3.');
  assert.equal(expanded.blocks.length, 5);
  assert.ok(expanded.blocks.some((block) => block.citations[0].quote === '* `status` - (Required) Dedicated status.'));
  assert.ok(expanded.blocks.every((block) => !block.text.includes('(Deprecated)')));
  for (const id of draft.selections) assert.ok(expanded.blocks.some((block) => block.citations[0].quote === choices.find((choice) => choice.selectionId === id).text));
  assert.equal(validateGrounding(expanded, [legacy, dedicated], publicValidator).status, 'answered');
});

test('bare-name expansion never invents definitions or promotes abstention and keeps the six-block bound', () => {
  const fields = { ...source, content: '* `status` - Required versioning state.\n\n* `mfa_delete` - Optional MFA-delete state.\n\n' + Array.from({ length: 5 }, (_, index) => `Warning ${index + 1}: preserve this complete passage.`).join('\n\n') };
  const question = 'State whether status and mfa_delete are required for S3.';
  const selections = ['C1.P2', 'C1.P3', 'C1.P4', 'C1.P5', 'C1.P6', 'C1.P7'];
  const limited = expandDraft({ status: 'answered', selections }, [fields], question);
  assert.equal(limited.status, 'abstained');
  assert.match(limited.reason, /complete passages exceed the answer block limit/);
  assert.deepEqual(limited.blocks, []);
  const abstained = expandDraft({ status: 'abstained', selections: [] }, [fields], question);
  assert.equal(abstained.status, 'abstained'); assert.deepEqual(abstained.blocks, []);
  const missing = expandDraft({ status: 'answered', selections: ['C1.P2'] }, [fields], 'Explain absent and mfa_delete arguments for S3.');
  assert.equal(missing.blocks.length, 1); assert.ok(missing.blocks[0].text.includes('MFA-delete'));
  const aws = expandDraft({ status: 'answered', selections: ['C1.P2'] }, [{ ...fields, sourceType: 'aws' }], question);
  assert.equal(aws.blocks.length, 1, 'Only Terraform argument bullets enter the coverage catalog');
});
