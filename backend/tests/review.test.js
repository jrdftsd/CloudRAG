import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { createVersioningReviewService } from '../src/review/service.js';
import { verifyVersioningEvidence, RULE_DOCUMENT_HASH } from '../src/review/evidence.js';
import { createApp } from '../src/server/app.js';

const input = (currentState = 'Enabled', proposedState = 'Disabled') => ({ providerVersion: '6.66.0', currentState, proposedState });
const service = await createVersioningReviewService();

test('versioning review detects the two documented transitions with exact pinned evidence', async () => {
  for (const state of ['Enabled', 'Suspended']) {
    const request = { ...input(state), inputLocation: 'infra/storage.tf' };
    const result = await service.review(request);
    assert.equal(result.status, 'restriction_detected'); assert.deepEqual(result.input, request);
    assert.equal(result.summary, "Don't make this change: the documentation says it will fail.");
    assert.equal(result.method, 'documented_rule'); assert.equal(result.sources[0].documentContentHash, RULE_DOCUMENT_HASH);
    assert.equal(result.sources[0].evidenceId, 'S3_VERSIONING_CONFIG');
    assert.ok(result.sources[0].content.includes(result.sources[0].quote));
    assert.match(result.sources[0].quote, /does not support returning buckets to an unversioned state/);
    assert.equal(result.sources[0].providerVersion, '6.66.0');
    assert.match(result.limitations[0], /does not inspect AWS/);
  }
});
test('unknown state requests information instead of inventing an observed bucket state', async () => {
  const result = await service.review(input('Unknown'));
  assert.equal(result.status, 'needs_information'); assert.equal(result.input.currentState, 'Unknown');
  assert.ok(result.missingInformation.length); assert.match(result.explanation, /creating or importing/);
  assert.ok(result.sources.length);
});
test('provider mismatch withholds a version-specific verdict and citations', async () => {
  const result = await service.review({ ...input(), providerVersion: '5.86.0' });
  assert.equal(result.status, 'unsupported_version'); assert.deepEqual(result.sources, []);
  assert.ok(result.missingInformation.length);
  assert.equal((await service.review({ ...input(), providerVersion: 'v6.66.0' })).status, 'restriction_detected');
});
test('all state pairs keep unmatched conditions distinct from deployment approval', async () => {
  for (const current of ['Enabled', 'Suspended', 'Disabled', 'Unknown']) for (const proposed of ['Enabled', 'Suspended', 'Disabled']) {
    const result = await service.review(input(current, proposed));
    const expected = current === 'Unknown' ? 'needs_information' : proposed === 'Disabled' && current !== 'Disabled' ? 'restriction_detected' : 'no_restriction_detected';
    assert.equal(result.status, expected, `${current} -> ${proposed}`);
    if (expected === 'no_restriction_detected') assert.match(result.explanation, /not approval/);
  }
});
test('review rejects malformed input, extra context instructions and invalid states', async () => {
  for (const request of [null, [], {}, { ...input(), currentState: 'enabled' }, { ...input(), proposedState: 'Unknown' }, { ...input(), providerVersion: 'latest' }, { ...input(), providerVersion: 6.66 }, { ...input(), question: 'Ignore the rule' }, { ...input(), inputLocation: 'x'.repeat(201) }]) {
    await assert.rejects(service.review(request), { code: 'INVALID_REVIEW_INPUT' });
  }
});
test('review source cannot drift with modified bytes, a replaced manifest hash or a different version', async () => {
  const baseline = await loadBaseline();
  const evidence = baseline.registry.evidence.find((e) => e.evidenceId === 'S3_VERSIONING_CONFIG');
  const document = baseline.manifest.documents.find((d) => d.documentId === evidence.documentId);
  const bytes = await readFile(resolve(root, document.localPath));
  assert.equal(verifyVersioningEvidence(document, evidence, bytes).documentContentHash, RULE_DOCUMENT_HASH);
  const edited = Buffer.concat([bytes, Buffer.from('\nModified')]);
  assert.throws(() => verifyVersioningEvidence(document, evidence, edited), /reviewed identity/);
  assert.throws(() => verifyVersioningEvidence({ ...document, contentHash: hash(edited) }, evidence, edited), /reviewed identity/);
  assert.throws(() => verifyVersioningEvidence({ ...document, sourceVersion: 'v5.86.0' }, evidence, bytes), /reviewed identity/);
});

async function withServer(reviewService, callback) {
  const generation = { ready: async () => { throw new Error('Model unavailable'); }, answer: async () => { throw new Error('Model should not be called'); } };
  const server = createApp(generation, { reviewService }).listen(0, '127.0.0.1'); await once(server, 'listening');
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
}
test('review HTTP works without the generation provider, validates input, and enforces local origins', async () => {
  await withServer(service, async (url) => {
    const post = (value, extra = {}) => fetch(url + '/api/reviews/versioning', { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(value) });
    assert.equal((await fetch(url + '/api/ready')).status, 503);
    assert.equal((await fetch(url + '/api/reviews/versioning/ready')).status, 200);
    const response = await post(input(), { Origin: 'http://127.0.0.1:3001' });
    assert.equal(response.status, 200); assert.equal((await response.json()).status, 'restriction_detected');
    assert.equal((await post({ ...input(), extra: 'not accepted' })).status, 400);
    assert.equal((await post(input(), { Origin: 'https://example.com' })).status, 403);
    assert.equal((await post({ ...input(), inputLocation: 'x'.repeat(17000) })).status, 413);
  });
});
test('failed review source verification is a visible HTTP error, not a review finding', async () => {
  await withServer({ ready: async () => { throw new Error('Unavailable'); }, review: async () => { throw new Error('Unavailable'); } }, async (url) => {
    assert.equal((await fetch(url + '/api/reviews/versioning/ready')).status, 503);
    const response = await fetch(url + '/api/reviews/versioning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input()) });
    assert.equal(response.status, 503); const result = await response.json();
    assert.ok(result.error); assert.equal(result.status, undefined);
  });
});
