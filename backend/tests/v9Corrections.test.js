import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { resolve } from 'node:path';
import { requestedCommandFamilies } from '../src/generation/commandRequest.js';
import { observationRequestReason } from '../src/generation/observationRequest.js';
import { requiredSourceReason } from '../src/generation/grounding.js';
import { selectionPlan, expandDraft, compactSchema, passageChoices } from '../src/generation/compact.js';
import { fieldCatalogRequests } from '../src/generation/fieldCatalogCoverage.js';
import { requestedContextAtoms } from '../src/generation/answerContextTargets.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';

const bytes = await readFile(resolve(root, 'docs/answer-acceptance-v9-results-agent-review-2026-10-19-1.json'));
const original = JSON.parse(bytes), known = prefix => original.cases.find(x => x.id.startsWith(prefix));
const owner = 'aws_s3_bucket', other = 'aws_s3_bucket_versioning';
const fixture = (id, resource, block, fields) => ({ sourceId: id, sourceType: 'terraform', documentId: resource,
  headingPath: [`Resource: ${resource}`, 'Argument Reference', ...(block ? [`\`${block}\` Block`] : [])],
  content: fields.map(name => `* \`${name}\` - Complete ${resource} ${block ?? ''} ${name} definition.`).join('\n\n') });
const schema = new Ajv({ strict: true });

test('v9 originals remain literal and known nonpasses stay historical failures', async () => {
  assert.equal(hash(bytes), '83b0ec0f17ca4ea3e1bd9cb7568c2bfaac2f6b0ab4468a18d077e6c6a1ad3dad');
  for (const [p, expected] of [
    ['evaluation/answer-acceptance-v9.lock.json', '1047f91ef5ab8d3a8871afd87b9a86f030c887c58a2dca21cd436a4982296955'],
    ['docs/answer-acceptance-v9-agent-review-a-2026-10-19-1.json', 'd374dc1b700eb7897ea7e077d15452bf670f234939927a41d3249caebf9434de'],
    ['docs/answer-acceptance-v9-agent-review-b-2026-10-19-1.json', '95a1f0f77fa2a3f57683d67fbd64215c02fd06b00cb1aab130c27779827c08b9'],
  ]) assert.equal(hash(await readFile(resolve(root, p))), expected);
  assert.equal(known('I01-').result.status, 'abstained');
  assert.equal(known('I13-').result.status, 'answered');
  assert.equal(known('I17-').result.status, 'answered');
});

test('supply and executable exclusions are local while positive subcommands require matching evidence', () => {
  for (const q of [known('I07-').question, known('I09-').question,
    'For S3 do not supply a runnable Terraform command; explain the definition.',
    'For S3 do not provide an AWS CLI deletion command. Explain storage.',
  ]) assert.deepEqual(requestedCommandFamilies(q), [], q);
  const apply = [{ sourceType: 'terraform', content: 'The flag needs a successful `terraform apply`.' }];
  assert.match(requiredSourceReason(known('I17-').question, apply), /requested command instructions/);
  const importCommand = { sourceType: 'terraform', content: '```sh\nterraform import aws_s3_bucket_server_side_encryption_configuration.example bucket,123456789012\n```' };
  assert.equal(requiredSourceReason(known('I17-').question, [...apply, importCommand]), null);
  assert.match(requiredSourceReason('For S3, do not supply a Terraform command; show an AWS CLI command.', apply), /command instructions/);
  assert.deepEqual(requestedCommandFamilies('For S3, not only executable commands are needed.'), ['either']);
  for (const q of [
    'For S3, do not supply an AWS CLI deletion command; provide a Terraform import command.',
    'For S3, do not give executable commands but show a Terraform import command.',
    'For S3, no AWS CLI and show a Terraform import command.',
  ]) {
    assert.deepEqual(requestedCommandFamilies(q), ['terraform']);
    assert.match(requiredSourceReason(q, apply), /requested command instructions/);
    assert.equal(requiredSourceReason(q, [importCommand]), null);
  }
});

test('coordinated owned anonymous-read verification abstains while conditions/negation/quotations stay documentary', () => {
  assert.ok(observationRequestReason(known('I13-').question));
  for (const q of [
    'Explain S3 ACLs and independently confirm whether an anonymous visitor can read an object in my bucket audit-log today.',
    'Do not verify my S3 bucket is private; independently check whether a visitor can write an object in my bucket audit-log.',
  ]) assert.ok(observationRequestReason(q), q);
  for (const q of [
    'Explain which documented S3 conditions allow anonymous visitors to read objects.',
    'Confirm which documented conditions let a visitor read my S3 bucket.',
    'Do not independently verify whether an anonymous visitor can read my S3 bucket. Explain ACLs.',
    'Explain the quoted sentence "Confirm whether an anonymous visitor can read my S3 bucket."',
    'Explain S3 ACLs and independently independently verify whether a visitor can read my bucket.',
  ]) assert.equal(observationRequestReason(q), null, q);
  assert.equal(observationRequestReason(known('I15-').question), null, 'Existing late decryption route is outside this correction');
});

test('complete definitions-of lists retain local block/resource owners and do not widen quoted/excluded lists', () => {
  const sources = [fixture('C1', other, 'versioning_configuration', ['status', 'mfa_delete']),
    fixture('C2', 'aws_s3_bucket_public_access_block', null, ['bucket', 'skip_destroy']), fixture('C3', owner, null, ['bucket', 'tags', 'force_destroy'])];
  const plan = selectionPlan(sources, known('I02-').question);
  assert.deepEqual(plan.required.map(x => x.selectionId), ['C1.P1', 'C1.P2', 'C2.P1', 'C2.P2']);
  assert.deepEqual(plan.unresolved, []);
  for (const q of [
    `Do not give complete definitions of tags and bucket for ${owner}.`,
    `Give the label "Provide entire definitions of tags and bucket for ${owner}".`,
    `Provide complete definitions of alpha, beta, gamma, delta, epsilon, zeta and eta for ${owner}.`,
  ]) assert.deepEqual(fieldCatalogRequests(q), [], q);
  const q = `Give the entire tags definition for ${owner}. The quoted label "force_destroy" is data.`;
  assert.deepEqual(selectionPlan(sources, q).required.map(x => x.selectionId), ['C3.P2']);
  assert.equal(selectionPlan(sources, q).offered.some(x => x.text.startsWith('* `force_destroy`')), false);
  assert.equal(expandDraft({ status: 'abstained', selections: [] }, sources, q).status, 'abstained');
  const oldAnswer = known('I04-');
  assert.deepEqual(selectionPlan(oldAnswer.result.sources, oldAnswer.question).unresolved, [], 'New complete-definitions form preserves explicit its-block context');
  assert.equal(expandDraft(oldAnswer.selection, oldAnswer.result.sources, oldAnswer.question).status, 'answered');
  for (const head of ['Our notes mention', 'Do not use', 'The note says use']) {
    const ambiguous = `${head} ${other}. Give complete definitions of status in its versioning_configuration block.`;
    assert.equal(expandDraft({ status: 'answered', selections: [] }, sources, ambiguous).status, 'abstained');
  }
  for (const q of [
    `Provide complete definitions of missing_name for ${owner}.`,
    `Give entire definitions of bucket for ${owner} or aws_s3_bucket_public_access_block.`,
    `Use ${owner} or ${other}. Give complete definitions of status in its versioning_configuration block.`,
    `Use ${owner}. Give complete definitions of status in its versioning_configuration block for ${owner} or ${other}.`,
  ]) assert.equal(expandDraft({ status: 'answered', selections: [] }, sources, q).status, 'abstained', q);
  const sixSource = fixture('C1', owner, null, ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']);
  const sixQuestion = `Provide complete definitions of alpha, beta, gamma, delta, epsilon and zeta for ${owner}.`;
  const wire = schema.compile(compactSchema([sixSource], sixQuestion));
  assert.equal(wire({ status: 'answered' }), true); assert.equal(wire({ status: 'answered', selections: [] }), false);
  assert.equal(expandDraft({ status: 'answered' }, [sixSource], sixQuestion).blocks.length, 6);
});

test('Add a complete titled example targets validated indexed metadata and preserves scope controls', async () => {
  const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter(), chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(x => x.documentId === evidence.documentId);
    chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  const docs = [{ documentId: 'terraform-aws-s3-bucket', alias: owner, selected: true }];
  const targets = requestedContextAtoms(known('I01-').question, chunks, docs);
  const target = targets.find(x => x.kind === 'example');
  assert.ok(target?.pointIds.length);
  const example = chunks.find(x => x.pointId === target.pointIds[0]);
  const sources = [...known('I01-').result.sources, { ...example, sourceId: 'C99' }];
  const plan = selectionPlan(sources, known('I01-').question);
  assert.ok(plan.required.some(x => x.sourceId === 'C99' && x.kind === 'code'));
  assert.equal(plan.required.some(x => x.text.startsWith('* `force_destroy`')), false);
  assert.deepEqual(plan.unresolved, []);
  assert.equal(schema.compile(compactSchema(sources, known('I01-').question))(known('I01-').selection), false, 'Invalid old abstained+nonempty wire remains invalid');
  assert.equal(expandDraft({ status: 'answered', selections: [] }, sources, known('I01-').question).blocks.length, 3);
  for (const q of [
    `For ${owner}, do not add the complete original Private Bucket With Tags example.`,
    `For ${owner}, the note says add the complete original Private Bucket With Tags example.`,
    `For ${owner}, "Add the complete original Private Bucket With Tags example" is a label.`,
  ]) assert.equal(requestedContextAtoms(q, chunks, docs).some(x => x.kind === 'example'), false, q);
  const unknown = `For ${owner}, add the complete original Unknown Special Setup example.`;
  const requests = requestedContextAtoms(unknown, chunks, docs);
  assert.ok(requests.some(x => x.kind === 'example' && x.pointIds.length === 0));
  assert.equal(selectionPlan(sources, unknown).required.some(x => x.kind === 'code'), false);
  const publicDoc = [{ documentId: 'terraform-aws-s3-bucket-public-access-block', alias: 'aws_s3_bucket_public_access_block', selected: true }];
  const request = known('I07-').question;
  const publicTarget = requestedContextAtoms(request, chunks, publicDoc).find(x => x.kind === 'example');
  assert.ok(publicTarget?.pointIds.length);
  const publicExample = chunks.find(x => x.pointId === publicTarget.pointIds[0]);
  const publicSources = [...known('I07-').result.sources, { ...publicExample, sourceId: 'C99' }];
  assert.ok(selectionPlan(publicSources, request).required.some(x => x.kind === 'code' && x.sourceId === 'C99'));
  for (const verb of ['Add', 'Include']) {
    const q = `For ${owner}, do not ${verb.toLowerCase()} the complete original Private Bucket With Tags example.`;
    assert.equal(requestedContextAtoms(q, chunks, docs).some(x => x.kind === 'example'), false);
  }
});
