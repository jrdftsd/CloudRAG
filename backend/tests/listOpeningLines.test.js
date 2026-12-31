import test from 'node:test';
import assert from 'node:assert/strict';
import { expandDraft, passageChoices } from '../src/generation/compact.js';
import { chunks } from './answerServiceHarness.js';

const sources = chunks.map((chunk, index) => ({ sourceId: `C${index + 1}`, ...chunk }));
const find = start => { const found = passageChoices(sources).filter(choice => choice.text.startsWith(start)); assert.equal(found.length, 1, start); return found[0]; };
const show = (...starts) => expandDraft({ status: 'answered', selections: starts.map(start => find(start).selectionId) }, sources).blocks;

const FEATURES = 'Amazon S3 standard storage offers the following features:', AVAILABILITY = '+ Designed to provide 99.999999999%';
const STEPS = '**Ensure that your Amazon S3 buckets', ADVISOR = '+ Use [AWS Trusted Advisor]';

test('a list item is shown and cited with the line that opens its list', () => {
  const [block] = show(AVAILABILITY);
  assert.equal(block.text, `Data protection in Amazon S3\n\n${FEATURES}\n\n+ Designed to provide 99.999999999% durability and 99.99% availability of objects over a given year.`);
  assert.deepEqual(block.citations.map(citation => citation.quote), [find(AVAILABILITY).text, FEATURES]);
  assert.equal(new Set(block.citations.map(citation => citation.sourceId)).size, 1);
});

test('a "For more information" line inside a list does not end the list', () => {
  const [block] = show(ADVISOR);
  assert.match(block.text, /make sure that your S3 bucket is not public\. The following are some of the steps that you can take to block public access:\n\n\+ Use AWS Trusted Advisor to inspect your Amazon S3 implementation\.$/);
  assert.equal(block.citations[1].quote, find(STEPS).text);
});

test('an opening line is shown once', () => {
  const count = blocks => blocks.map(block => block.text).join('\n').split(FEATURES).length - 1;
  assert.equal(count(show(AVAILABILITY, '+ Backed with the [Amazon S3 Service Level Agreement.]')), 1);
  assert.equal(count(show(FEATURES, AVAILABILITY)), 1);
  assert.equal(count(show(AVAILABILITY, FEATURES)), 1);
});

test('settings, topic lists, plain paragraphs and code are shown as before', () => {
  for (const start of ['* `block_public_acls`', '* `mfa_delete`', '* `skip_destroy`', '+ [Configuring MFA delete]', '+ Automatic inheritance:', 'By default, S3 Versioning is disabled', 'Apart from S3 Versioning'])
    assert.equal(show(start)[0].citations.length, 1, start);
  const code = passageChoices(sources).find(choice => choice.kind === 'code');
  assert.deepEqual(expandDraft({ status: 'answered', selections: [code.selectionId] }, sources).blocks, [{ text: code.text, citations: [{ sourceId: code.sourceId, quote: code.text }] }]);
});
