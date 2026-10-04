import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { requestedCommandFamilies, COMMAND_REQUEST_PROTOCOL } from '../src/generation/commandRequest.js';
import { requiredSourceReason } from '../src/generation/grounding.js';
import { root, loadBaseline } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';

const prose = [
  { sourceType: 'aws', content: 'ListBuckets, GetBucketAcl, GetBucketWebsite and GetBucketPolicy are API operations.' },
  { sourceType: 'terraform', content: '```terraform\nresource "aws_s3_bucket" "example" { bucket = "example" }\n```' },
];
const awsCommand = { sourceType: 'aws', content: '```sh\naws s3 ls\n```' };
const terraformCommand = { sourceType: 'terraform', content: 'Run `terraform apply` after changing the bucket configuration.' };

test('explicit local command exclusions permit API/prose requests without executable evidence', () => {
  const questions = [
    'Give S3 API-operation names, not a shell command.',
    'Give S3 API-operation names, not commands.',
    'No AWS CLI commands: list S3 API operations.',
    'For S3, do not provide a Terraform command; explain the configuration.',
    "For S3, don't show me an AWS CLI command. Give operation names.",
    'For S3, I am not asking for a shell command.',
    'List S3 APIs instead of a command.',
    'List S3 APIs rather than shell commands.',
    'Omit shell commands for S3; show the API names.',
    'Without CLI commands and Terraform commands, list S3 APIs.',
    'Not a shell command or an AWS CLI command: give S3 operation names.',
  ];
  for (const question of questions) {
    assert.deepEqual(requestedCommandFamilies(question), [], question);
    assert.equal(requiredSourceReason(question, prose), null, question);
  }
});

test('positive executable requests preserve family distinctions and require every requested family', () => {
  const questions = [
    ['Show an S3 AWS CLI command.', ['aws']],
    ['Give a Terraform command for AWS S3.', ['terraform']],
    ['For AWS S3, give a shell command.', ['aws']],
    ['Show a command for an S3 bucket.', ['either']],
    ['Show AWS and Terraform commands for S3.', ['aws', 'terraform']],
    ['Show AWS or Terraform commands for S3.', ['either']],
  ];
  for (const [question, families] of questions) {
    assert.deepEqual(requestedCommandFamilies(question), families, question);
    assert.match(requiredSourceReason(question, prose), /requested command instructions/, question);
  }
  assert.ok(requiredSourceReason(questions[0][0], [...prose, terraformCommand]));
  assert.ok(requiredSourceReason(questions[1][0], [...prose, awsCommand]));
  assert.equal(requiredSourceReason(questions[0][0], [...prose, awsCommand]), null);
  assert.equal(requiredSourceReason(questions[1][0], [...prose, terraformCommand]), null);
  for (const command of [awsCommand, terraformCommand]) assert.ok(requiredSourceReason(questions[4][0], [...prose, command]));
  assert.equal(requiredSourceReason(questions[4][0], [...prose, awsCommand, terraformCommand]), null);
  assert.equal(requiredSourceReason(questions[5][0], [...prose, terraformCommand]), null);
});

test('a negative phrase never suppresses a separate positive command request', () => {
  const questions = [
    ['Do not give a Terraform command; show an AWS CLI command for S3.', 'aws'],
    ['I want S3 API names, not a Terraform command, and show an AWS CLI command.', 'aws'],
    ['Provide an AWS CLI command for S3, not a Terraform command.', 'aws'],
    ['No AWS CLI commands; show a Terraform command for S3.', 'terraform'],
    ['Give a Terraform command for S3 and do not show an AWS CLI command.', 'terraform'],
    ['For S3, not a shell command. Then provide a command.', 'either'],
    ['For S3, no shell commands but include a CLI command.', 'either'],
    ['Give a command for S3, not an AWS CLI command or a Terraform command.', 'either'],
  ];
  for (const [question, family] of questions) {
    assert.deepEqual(requestedCommandFamilies(question), [family], question);
    assert.match(requiredSourceReason(question, prose), /requested command instructions/, question);
  }
});

test('ambiguous negation and not-only requests remain conservative; prose gates stay separate', () => {
  for (const question of [
    'For S3, not just a shell command: include its explanation.',
    'For S3, not only commands are needed.',
    'I do not know the AWS CLI command for S3.',
    'Is a CLI command necessary for an S3 bucket?',
    'The shell command is not needed for S3.',
  ]) assert.match(requiredSourceReason(question, prose), /requested command instructions/, question);
  assert.deepEqual(requestedCommandFamilies('S3 command_queue and shellfish are identifiers.'), []);
  assert.match(requiredSourceReason('Give AWS S3 best-practice guidance, not a shell command.', [prose[1]]), /missing the requested AWS guidance/);
  assert.match(requiredSourceReason('Explain the Terraform S3 configuration without shell commands.', [prose[0]]), /missing the requested Terraform documentation/);
});

test('saved B10 false abstention is preserved while the corrected gate permits its pinned API evidence', async () => {
  const saved = JSON.parse(await readFile(resolve(root, 'docs/answer-acceptance-v2-results-agent-review-2026-10-03-1.json'), 'utf8')).cases.find((entry) => entry.id === 'B10-policy-audit-guidance');
  const spec = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v2.json'), 'utf8')).cases.find((entry) => entry.id === saved.id);
  assert.equal(saved.question, spec.question);
  assert.equal(saved.status, 'abstained');
  assert.equal(saved.reason, 'The retrieved context does not contain the requested command instructions.');
  assert.equal(saved.selection, undefined, 'Historical gate did not run a selector');
  const baseline = await loadBaseline();
  const { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidenceId of new Set(saved.sources.map((entry) => entry.evidenceId))) {
    const evidence = baseline.registry.evidence.find((entry) => entry.evidenceId === evidenceId);
    const document = baseline.manifest.documents.find((entry) => entry.documentId === evidence.documentId);
    const markdown = await readFile(resolve(root, document.localPath), 'utf8');
    chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  for (const entry of saved.sources) {
    const original = chunks.find((chunk) => chunk.pointId === entry.pointId);
    assert.ok(original, 'Saved point must exist in the pinned corpus');
    assert.equal(entry.content, original.content);
    assert.equal(entry.contentHash, original.contentHash);
    assert.equal(entry.documentContentHash, original.documentContentHash);
  }
  const guidance = saved.sources.find((entry) => entry.evidenceId === 'AWS_S3_PUBLIC_ACCESS_GUIDANCE');
  for (const operation of ['ListBuckets', 'GetBucketAcl', 'GetBucketWebsite', 'GetBucketPolicy']) assert.ok(guidance.content.includes(operation));
  assert.equal(COMMAND_REQUEST_PROTOCOL, 'command-request-1.0.0');
  assert.deepEqual(requestedCommandFamilies(saved.question), []);
  assert.equal(requiredSourceReason(saved.question, saved.sources), null);
  assert.match(requiredSourceReason(`${saved.question} Also provide an AWS CLI command.`, saved.sources), /requested command instructions/);
});
