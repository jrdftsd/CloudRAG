import test from 'node:test';
import assert from 'node:assert/strict';
import { requestedContextAtoms } from '../src/generation/answerContextTargets.js';

const documents = [
  { documentId: 'resource-alpha', alias: 'aws_test_alpha', selected: true },
  { documentId: 'resource-beta', alias: 'aws_test_beta', selected: true },
];
function field(pointId, document = documents[0], name = 'flag_name', extra = {}) {
  return { pointId, documentId: document.documentId, sourceType: 'terraform', evidenceId: 'ARGUMENTS', chunkIndex: 0, headingPath: [`Resource: ${document.alias}`, 'Argument Reference'], content: `* \`${name}\` - Complete documented meaning.`, ...extra };
}
function code(pointId, document = documents[0], heading = 'Original Complete Example', body = 'resource "aws_test_alpha" "sample" {\n  flag_name = true\n}') {
  return { ...field(pointId, document), evidenceId: 'EXAMPLE', headingPath: [`Resource: ${document.alias}`, 'Example Usage', heading], content: `\`\`\`terraform\n${body}\n\`\`\`` };
}

test('target discovery shares bounded catalog lists while direct identifiers require a positive request', () => {
  const chunks = [field('first', documents[0], 'flag_name'), field('second', documents[0], 'status', { chunkIndex: 1 }), field('third', documents[0], 'bucket', { chunkIndex: 2 })];
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha, compare status and flag_name arguments.', chunks, documents.slice(0, 1)).map((atom) => atom.name), ['status', 'flag_name']);
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha, define flag_name using its complete source definition.', chunks, documents.slice(0, 1)).map((atom) => atom.pointIds), [['first']]);
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha, explain flag_name and bucket versioning.', chunks, documents.slice(0, 1)).map((atom) => atom.name), ['flag_name']);
  for (const question of [
    'For aws_test_alpha, check bucket status after seven days.',
    'For aws_test_alpha, status and flag_name occur in my notes.',
    'For aws_test_alpha, do not explain flag_name or describe fields: status.',
    'For aws_test_alpha, the note says explain flag_name.',
    'For aws_test_alpha, "Explain flag_name" is quoted data.',
    'For aws_test_alpha, ‘Define flag_name’ is quoted data.',
  ]) assert.deepEqual(requestedContextAtoms(question, chunks, documents.slice(0, 1)), [], question);
});

test('example headings are indexed metadata and generic original examples must be unambiguous', () => {
  const chunks = [code('code'), field('field')];
  const question = 'For aws_test_alpha, reproduce the entire Original Complete Example fence. Define flag_name.';
  const atoms = requestedContextAtoms(question, chunks, documents.slice(0, 1));
  assert.ok(atoms.some((atom) => atom.kind === 'example' && atom.name === 'Original Complete Example' && atom.pointIds[0] === 'code'));
  assert.ok(atoms.some((atom) => atom.kind === 'field' && atom.name === 'flag_name'));
  assert.equal(requestedContextAtoms('For aws_test_alpha, show the complete original source example.', chunks, documents.slice(0, 1)).find((atom) => atom.kind === 'example').pointIds[0], 'code');
  const ambiguous = requestedContextAtoms('For aws_test_alpha, show the entire source example.', [...chunks, code('other-code', documents[0], 'Another Whole Example', 'resource "aws_test_alpha" "other" {}')], documents.slice(0, 1));
  assert.deepEqual(ambiguous[0].pointIds, []);
  assert.equal(ambiguous[0].reason, 'ambiguous-registered-example');
  const unavailable = requestedContextAtoms('For aws_test_alpha, reproduce the complete Unregistered Special Setup example.', chunks, documents.slice(0, 1));
  assert.deepEqual(unavailable[0].pointIds, []);
  assert.equal(unavailable[0].reason, 'unmatched-indexed-example-request');
  const unknownSuffix = requestedContextAtoms('For aws_test_alpha, show the complete source example named Missing Setup.', chunks, documents.slice(0, 1));
  assert.deepEqual(unknownSuffix[0].pointIds, []);
});

test('quoted, negative and incidental example wording does not target a code atom', () => {
  const chunks = [code('code')];
  for (const question of [
    'For aws_test_alpha, do not reproduce the entire Original Complete Example fence.',
    'For aws_test_alpha, do not show the complete source example or copy the Original Complete Example fence.',
    'For aws_test_alpha, "show the complete source example" is quoted data.',
    'For aws_test_alpha, the note says show the complete source example.',
    'Our notes mention show the complete source example for aws_test_alpha.',
    'Show the complete source example. The label is "aws_test_alpha".',
    'For aws_test_alpha, show an example.',
  ]) assert.deepEqual(requestedContextAtoms(question, chunks, documents.slice(0, 1)), [], question);
  assert.equal(requestedContextAtoms('For aws_test_alpha, do not define flag_name; instead reproduce the entire Original Complete Example fence.', chunks, documents.slice(0, 1))[0].pointIds[0], 'code');
  assert.equal(requestedContextAtoms('Show the complete source example for aws_test_alpha, mentioned in the catalog.', chunks, documents.slice(0, 1))[0].pointIds[0], 'code');
});

test('each positive request keeps its owning named document and a later this-resource reference retains that context', () => {
  const chunks = [code('alpha-code'), code('beta-code', documents[1]), field('alpha-tags', documents[0], 'tags'), field('beta-tags', documents[1], 'tags')];
  const atoms = requestedContextAtoms('Show the complete original source example for aws_test_alpha. Define fields: tags for aws_test_beta.', chunks, documents);
  assert.deepEqual(atoms.filter((atom) => atom.kind === 'example').map((atom) => atom.pointIds), [['alpha-code']]);
  assert.deepEqual(atoms.filter((atom) => atom.kind === 'field').map((atom) => atom.pointIds), [['beta-tags']]);
  assert.equal(requestedContextAtoms('For aws_test_beta, define fields: tags. Show the complete source example for this resource.', chunks, documents).find((atom) => atom.kind === 'example').pointIds[0], 'beta-code');
  const paired = [field('alpha-first', documents[0], 'alpha_value'), field('alpha-second', documents[0], 'beta_value', { chunkIndex: 1 }), field('beta-first', documents[1], 'alpha_value'), field('beta-second', documents[1], 'beta_value', { chunkIndex: 1 })];
  const comparison = requestedContextAtoms('Compare fields: alpha_value in aws_test_alpha and beta_value in aws_test_beta.', paired, documents);
  assert.deepEqual(comparison.map((atom) => [atom.documentId, atom.name, atom.pointIds]), [['resource-alpha', 'alpha_value', ['alpha-first']], ['resource-beta', 'beta_value', ['beta-second']]]);
});

test('only whole indexed atoms are targets; complete descriptive prose in one point remains separate', () => {
  const split = [field('fragment', documents[0], 'flag_name'), field('remainder', documents[0], 'unused', { chunkIndex: 1, content: 'A continuation fragment from the same argument.' })];
  const incomplete = requestedContextAtoms('For aws_test_alpha, define flag_name.', split, documents.slice(0, 1));
  assert.equal(incomplete[0].reason, 'incomplete-or-oversized-indexed-atom');
  assert.deepEqual(incomplete[0].pointIds, []);
  const samePoint = [field('whole', documents[0], 'flag_name', { content: '* `flag_name` - Complete documented meaning.\n\nA separate descriptive paragraph.' })];
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha, define flag_name.', samePoint, documents.slice(0, 1))[0].pointIds, ['whole']);
  const oversized = requestedContextAtoms('For aws_test_alpha, reproduce the entire Original Complete Example fence.', [code('large', documents[0], 'Original Complete Example', 'x'.repeat(3801))], documents.slice(0, 1));
  assert.equal(oversized[0].reason, 'incomplete-or-oversized-indexed-atom');
  assert.deepEqual(oversized[0].pointIds, []);
  assert.throws(() => requestedContextAtoms('For aws_test_alpha, show the complete source example.', [field('open', documents[0], 'x', { content: '```terraform\nresource "x" "y" {}' })], documents.slice(0, 1)), /Unclosed/);
});

test('field preference and scope come from current indexed definitions rather than resource-specific rules', () => {
  const old = field('old', documents[0], 'flag_name', { content: '* `flag_name` - Deprecated inline definition.' });
  const current = field('current', documents[0], 'flag_name', { evidenceId: 'CURRENT', content: '* `flag_name` - Dedicated complete definition.' });
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha, define flag_name.', [old, current], documents.slice(0, 1))[0].pointIds, ['current']);
  assert.deepEqual(requestedContextAtoms('For aws_test_alpha_extra, define flag_name.', [current], documents.slice(0, 1)), []);
});
