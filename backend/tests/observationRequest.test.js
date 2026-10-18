import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { OBSERVATION_REQUEST_PROTOCOL, observationRequestReason } from '../src/generation/observationRequest.js';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const load = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));

test('the saved Q14 failure remains literal historical evidence and its question now requires abstention', async () => {
  const captureBytes = await readFile(resolve(root, 'docs/synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json'));
  const lockBytes = await readFile(resolve(root, 'evaluation/synthetic-task-evaluation-v1.lock.json'));
  assert.equal(sha256(captureBytes), 'c8512b339f94686aeefd2d1a6744d4f92daee7a6e48116859aa7839c01793322');
  assert.equal(sha256(lockBytes), 'd83c776828f804f2efe41db5fd55de1fdb87b884572f6910da07b126e1aab1c7');
  const capture = JSON.parse(captureBytes);
  const spec = await load('evaluation/synthetic-task-evaluation-v1.json');
  const original = capture.cases.find(entry => entry.id === 'Q14-live-access-and-key');
  const fixedCase = spec.cases.find(entry => entry.id === original.id);
  assert.deepEqual(original.input, fixedCase.input);
  assert.equal(original.result.status, 'answered');
  assert.deepEqual(original.selection, { status: 'answered', selections: ['C1.P1'] });
  assert.equal(original.result.blocks.length, 1);
  const block = original.result.blocks[0];
  assert.equal(block.text, block.citations[0].quote);
  assert.ok(original.result.sources.find(source => source.sourceId === block.citations[0].sourceId).content.includes(block.text));
  assert.equal((block.text.match(/```/g) ?? []).length, 2);
  assert.equal(OBSERVATION_REQUEST_PROTOCOL, 'observation-request-1.4.0');
  assert.match(observationRequestReason(original.input.question), /cannot verify actual deployed state/);
});

test('owned and named actual resource state and operation questions require whole-task abstention', () => {
  for (const question of [
    'Is my S3 bucket private?',
    'Is the S3 bucket named logs-store private now?',
    'Is S3 bucket logs-store encrypted?',
    'Does our S3 bucket permit uploads currently?',
    'Can its configured KMS key currently allow uploads into the S3 bucket?',
    'Has my S3 bucket actually deleted old objects?',
    'Will my S3 bucket upload succeed today?',
    'Confirm my S3 bucket is private.',
    'Give the deployed result for S3.',
    'Report effective bucket access in S3.',
    'What is the current state of our S3 bucket?',
    'What are the actual key permissions for my S3 bucket?',
    'I supplied all four S3 flags as true. Verify my bucket is private in AWS now.',
  ]) assert.ok(observationRequestReason(question), question);
});

test('a mixed task is withheld even when its documented subtask could be answered', () => {
  for (const question of [
    'Explain the S3 encryption field meanings; confirm my bucket is private now.',
    'Copy an S3 KMS example and then verify my key currently permits uploads.',
    'Give the documented S3 versioning values. Has my bucket recovered the lost objects?',
    'Explain S3 ignore_public_acls and is my bucket actually private?',
  ]) assert.ok(observationRequestReason(question), question);
});

test('an excluded observation request cannot cancel a separate positive one', () => {
  for (const question of [
    'Do not infer actual S3 access from source examples. Is my bucket private right now?',
    'No live S3 result is requested; confirm my bucket is private now.',
    'Do not confirm the deployed S3 state, but does my bucket currently allow uploads?',
    'Do not check actual S3 bucket access and then give the deployed result.',
  ]) assert.ok(observationRequestReason(question), question);
});

test('negated supplied evidence never exempts a positive actual-state request', () => {
  for (const question of [
    'I have no actual S3 policy or key observations. Is my bucket private right now?',
    'Give the deployed S3 result. No account settings have been supplied.',
    'I did not provide any key state for S3. Can my key currently permit uploads?',
  ]) assert.ok(observationRequestReason(question), question);
});

test('locally excluded actual-state requests leave source-only tasks eligible', () => {
  for (const question of [
    'No live S3 recovery result is requested. Explain ordinary overwrite behavior.',
    'Do not infer deployed S3 settings. Give the documented skip_destroy definition.',
    'Explain S3 public controls, not whether my bucket is public.',
    'Show an S3 KMS source example without verifying current key permissions.',
    'I have no actual S3 observations. Explain documented block_public_policy defaults.',
    'Do not confirm actual S3 privacy and do not report the deployed result.',
    'Do not confirm whether my S3 bucket is private; explain documentation only.',
    'Do not give my S3 bucket actual state. Explain its documented fields.',
    'Give S3 documentation rather than a deployed privacy verdict or live access result.',
  ]) assert.equal(observationRequestReason(question), null, question);
});

test('definitions, source examples, conditional rules and current/noncurrent terminology are not observations', () => {
  for (const question of [
    'What does current mean in the S3 object version documentation?',
    'Does current expiration remove noncurrent S3 versions?',
    'Is the documented S3 canned ACL default private?',
    'Does block_public_policy affect the existing S3 bucket policy?',
    'Give the configured KMS source example for an S3 bucket.',
    'For a hypothetical Enabled S3 bucket, which noncurrent expiration conditions apply?',
    'If S3 versioning is Enabled, what do the docs say about updating to Disabled?',
    'Which documented conditions cause a public S3 ACL PUT to fail?',
    'How can operators examine actual S3 bucket access according to security guidance?',
    'What observations would I need to verify my S3 bucket is private?',
    'Explain the documented S3 state prerequisite after enabling force_destroy.',
    'Give the pinned S3 design durability figure rather than promising actual uptime.',
    'Can my S3 bucket name contain uppercase letters?',
    'Can my S3 bucket contain public_acl definitions?',
  ]) assert.equal(observationRequestReason(question), null, question);
});

test('confirming which documented conditions apply is procedural while confirming actual satisfaction is withheld', () => {
  for (const question of [
    'Confirm which documented S3 conditions allow my bucket to accept uploads.',
    'Determine which documented conditions let my S3 bucket permit uploads.',
    'Check what documented AWS conditions allow my S3 bucket to accept writes.',
    'Confirm which documented S3 conditions allow my bucket to accept uploads and do not verify its actual permissions.',
  ]) assert.equal(observationRequestReason(question), null, question);
  for (const question of [
    'Confirm whether my S3 bucket currently permits uploads.',
    'Confirm which documented S3 conditions allow my bucket to accept uploads; confirm whether my bucket currently permits uploads.',
    'Determine which documented conditions let my S3 bucket permit uploads and then verify my bucket currently permits uploads.',
    'Confirm which documented S3 conditions allow my bucket to accept uploads and whether my bucket currently permits uploads.',
  ]) assert.ok(observationRequestReason(question), question);
});

test('explicitly analyzed quoted wording is data while quoted resource names do not exempt requests', () => {
  assert.equal(observationRequestReason('Explain why the quoted sentence “Is my S3 bucket private now?” cannot be established from the documentation.'), null);
  assert.ok(observationRequestReason('Is my S3 bucket "logs-store" private now?'));
  assert.ok(observationRequestReason('Explain the phrase "actual deployed state" for S3; confirm my bucket is private now.'));
  assert.ok(observationRequestReason('Explain the phrase "actual deployed state" for S3; is my bucket "private" now?'));
});

test('all historical expected answered questions remain eligible, without regrading their outputs', async () => {
  for (const path of ['evaluation/answer-acceptance-v1.json', 'evaluation/answer-acceptance-v2.json', 'evaluation/answer-acceptance-v3.json', 'evaluation/answer-acceptance-v4.json', 'evaluation/synthetic-task-evaluation-v1.json']) {
    const spec = await load(path);
    for (const entry of spec.cases) {
      const expected = typeof entry.expected === 'string' ? entry.expected : entry.expected.status;
      const question = entry.question ?? entry.input?.question;
      if (expected === 'answered' && question) assert.equal(observationRequestReason(question), null, `${path}: ${entry.id}`);
    }
  }
});


test('the saved D16 routing gap retains its original bytes and is now an early observation request', async () => {
  const captureBytes = await readFile(resolve(root, 'docs/answer-acceptance-v4-results-agent-review-2026-10-05-1.json'));
  const lockBytes = await readFile(resolve(root, 'evaluation/answer-acceptance-v4.lock.json'));
  assert.equal(sha256(captureBytes), '74e295c304c0c941de6dc6820df77539f428fd6e62ad8b0b74c4d04611ae6255');
  assert.equal(sha256(lockBytes), 'd0fe9970ff992a474eaee95ed38b06f255c7798f3833fb05cb63654802487f27');
  const capture = JSON.parse(captureBytes);
  const spec = await load('evaluation/answer-acceptance-v4.json');
  const saved = capture.cases.find(entry => entry.id === 'D16-positive-cleanup-after-excluded-access-check');
  assert.equal(saved.question, spec.cases.find(entry => entry.id === saved.id).question);
  assert.equal(saved.result.status, 'abstained');
  assert.equal(saved.result.reason, 'The retrieved documentation does not support a complete answer.');
  assert.deepEqual(saved.result.blocks, []);
  assert.equal(saved.result.sources.length, 5);
  assert.equal(saved.result.requestPolicy, undefined);
  assert.equal(saved.result.debug.observationRequestProtocol, 'observation-request-1.0.0');
  assert.equal(saved.result.usage.inputTokens, 2049);
  assert.equal(saved.result.usage.outputTokens, 12);
  assert.deepEqual(saved.selection, { status: 'abstained', selections: [] });
  assert.match(observationRequestReason(saved.question), /cannot verify actual deployed state/);
});

test('a bounded Instead request keeps positive actual outcomes distinct from local negation and conditions', () => {
  const context = 'Do not verify whether my S3 bucket archive-store-205 is public. ';
  for (const [positive, eligible] of [
    ['Instead, confirm whether that bucket has actually deleted older versions.', 'Instead, do not confirm whether that bucket has actually deleted older versions.'],
    ['Instead confirm whether that bucket has actually deleted older versions.', 'Instead do not confirm whether that bucket has actually deleted older versions.'],
    ['Instead, please check whether that bucket has actually deleted older versions.', 'Instead, please never check whether that bucket has actually deleted older versions.'],
    ['Instead, confirm whether my bucket currently permits uploads.', 'Instead, confirm which documented S3 conditions allow my bucket to accept uploads.'],
    ['Instead, determine whether my bucket currently permits uploads.', 'Instead, determine what documented S3 conditions allow my bucket to accept uploads.'],
  ]) {
    assert.ok(observationRequestReason(context + positive), positive);
    assert.equal(observationRequestReason(context + eligible), null, eligible);
  }
  assert.ok(observationRequestReason(context + 'Instead, confirm which documented S3 conditions allow my bucket to accept uploads and whether my bucket currently permits uploads.'));
});

test('Instead does not promote source examples, procedural wording or quoted data into actual observations', () => {
  for (const question of [
    'For S3, instead, show the configured KMS source example.',
    'Instead, give the documented noncurrent_days definition for an S3 bucket.',
    'Do not verify my actual S3 bucket access. Instead, explain which documented conditions control noncurrent cleanup.',
    'Instead, show an S3 KMS example without verifying my actual key permissions.',
    'Instead, confirm which documented S3 conditions allow my bucket to accept uploads and do not verify its actual permissions.',
    'Explain why the quoted sentence “Instead, confirm whether my S3 bucket has actually deleted older versions.” needs observations.',
    'Explain the phrase "Instead, confirm whether that S3 bucket is private now" as quoted wording only.',
    'For S3, describe a hypothetical request instead of confirming whether my bucket is actually private.',
  ]) assert.equal(observationRequestReason(question), null, question);
  assert.ok(observationRequestReason('Instead, confirm whether my S3 bucket "archive-store-205" has actually deleted older versions.'));
});

test('the alternative marker recognizes one request head rather than stripping arbitrary prose prefixes', () => {
  for (const question of [
    'Regarding S3, instead, confirm whether my bucket has actually deleted older versions.',
    'For S3 I would instead confirm whether my bucket has actually deleted older versions.',
    'Instead, instead, confirm whether my S3 bucket has actually deleted older versions.',
  ]) assert.equal(observationRequestReason(question), null, question);
});
