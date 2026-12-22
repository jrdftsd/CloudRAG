import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline } from '../scripts/validateBaseline.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { selectionPlan, passageChoices, expandDraft, compactSchema, requestedBareFields, SELECTION_PROTOCOL } from '../src/generation/compact.js';
import { fieldCatalogRequests } from '../src/generation/fieldCatalogCoverage.js';
import { validateGrounding } from '../src/generation/grounding.js';
const capturePath = 'docs/answer-acceptance-v8-results-agent-review-2026-10-11-1.json';
const bytes = await readFile(resolve(root, capturePath));
const saved = JSON.parse(bytes).cases.filter(entry => /^H0[237]-/.test(entry.id));
const fixture = (id, owner, block, names = ['alpha', 'beta']) => ({ sourceId: id, sourceType: 'terraform', documentId: owner,
  headingPath: [`Resource: ${owner}`, 'Argument Reference', ...(block ? [`\`${block}\` Block`] : [])],
  content: names.map(name => `* \`${name}\` - Complete ${block ?? owner} definition with all restrictions.`).join('\n\n') });
const owner = 'aws_s3_bucket', other = 'aws_s3_bucket_versioning';
const source = fixture('C1', owner);
const answered = { status: 'answered', selections: [] };

test('v8 offline replay verifies original capture/lock/ledgers and actual source payloads before expansion', async () => {
  assert.equal(hash(bytes), '0052eb8df796ba1d00ef19ff9da712646a8e950e023416d9ad8da91855b8f0ae');
  for (const [path, expected] of [
    ['evaluation/answer-acceptance-v8.lock.json', '7e77167802acbfe3cd4d53e642ad7ed8d4024f05d72168b1fda75d124d528754'],
    ['docs/answer-acceptance-v8-agent-review-a-2026-10-11-1.json', '22a12243575659746b9ae96df9f5a54df5c0460a89468e4b83d64c65afcd937b'],
    ['docs/answer-acceptance-v8-agent-review-b-2026-10-11-1.json', '05803c0f6b9c81c1cd89adaa3d15cf2fd1f66362685e3ee7ff2dce90a8028dcb'],
  ]) assert.equal(hash(await readFile(resolve(root, path))), expected);
  const baseline = await loadBaseline(), { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(document => document.documentId === evidence.documentId);
    assert.equal(hash(await readFile(resolve(root, document.localPath))), document.contentHash);
    chunks.push(...chunkEvidence({ markdown: await readFile(resolve(root, document.localPath), 'utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  const validator = new Ajv({ strict: true }).compile(JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'))));
  const expectedIds = [['C1.P1', 'C1.P3', 'C1.P4', 'C2.P1'], ['C1.P2', 'C1.P3', 'C2.P2', 'C2.P3', 'C2.P4'], ['C1.P1', 'C4.P3', 'C5.P1']];
  for (const [index, entry] of saved.entries()) {
    for (const s of entry.result.sources) {
      const chunk = chunks.find(chunk => chunk.pointId === s.pointId);
      assert.ok(chunk);
      for (const key of ['content', 'contentHash', 'documentId', 'headingPath', 'sourceRevision', 'sourceType', 'canonicalUrl']) if (chunk[key] !== undefined) assert.deepEqual(s[key], chunk[key], key);
    }
    const result = expandDraft(entry.selection, entry.result.sources, entry.question);
    const expected = passageChoices(entry.result.sources).filter(choice => expectedIds[index].includes(choice.selectionId));
    assert.equal(result.status, 'answered');
    assert.deepEqual(result.blocks.map(b => b.citations[0].quote).sort(), expected.map(c => c.text).sort());
    assert.equal(validateGrounding(result, entry.result.sources, validator).status, 'answered');
    assert.deepEqual(selectionPlan(entry.result.sources, entry.question).unresolved, []);
    assert.deepEqual(expandDraft({ status: 'abstained', selections: [] }, entry.result.sources, entry.question).blocks, []);
  }
});

test('selection-only positive bounded forms recognize articles, modifiers, bare/backticked/dotted fields and metadata blocks', () => {
  for (const article of ['a', 'an', 'the']) for (const family of ['field', 'argument', 'parameter']) {
    assert.equal(selectionPlan([source], `Please define alpha and beta as ${article} ${family} catalog for Terraform ${owner}.`).required.length, 2);
  }
  for (const modifier of ['complete', 'entire']) for (const family of ['field', 'argument', 'parameter']) {
    assert.equal(selectionPlan([source], `Explain the ${modifier} alpha and \`beta\` ${family} definitions of Terraform ${owner}.`).required.length, 2);
  }
  const nested = fixture('C2', owner, 'custom_scope');
  for (const question of [`Describe the custom_scope block parameters alpha or beta in Terraform ${owner}.`, `List custom_scope.alpha and custom_scope.beta as a parameter catalog for ${owner}.`]) {
    assert.deepEqual(selectionPlan([source, nested], question).required.map(c => c.sourceId), ['C2', 'C2']);
  }
});

test('separate explicit owners and local ownership override prior context without borrowing a continuation owner', () => {
  const sources = [source, fixture('C2', other)];
  const question = `Explain the entire alpha definition of ${owner} and the complete beta argument definition of ${other}.`;
  assert.deepEqual(selectionPlan(sources, question).required.map(c => c.sourceId), ['C1', 'C2']);
  assert.deepEqual(selectionPlan(sources, `From ${owner}, define beta as an argument catalog for ${other}.`).required.map(c => c.sourceId), ['C2']);
  const missingOwner = `Explain the entire alpha definition of ${owner} and the entire beta definition.`;
  assert.equal(expandDraft(answered, sources, missingOwner).status, 'abstained');
  const unrelated = `Discuss ${other}. Define alpha as an argument catalog.`;
  assert.equal(expandDraft(answered, sources, unrelated).status, 'abstained');
});

test('its block binds only an unambiguous explicit preceding request and local owners win', () => {
  const sources = [fixture('C1', owner, 'outer'), fixture('C2', owner, 'inner'), fixture('C3', other, 'inner')];
  const first = `Describe the outer block arguments alpha in ${owner}. `;
  const q = first + 'Separately explain beta in its inner block.';
  assert.deepEqual(selectionPlan(sources, q).required.map(c => c.sourceId), ['C1', 'C2']);
  assert.deepEqual(selectionPlan(sources, q.slice(0, -1) + ` for ${other}.`).required.map(c => c.sourceId), ['C1', 'C3']);
  for (const question of ['Explain beta in its inner block.', `Describe the outer block arguments alpha in ${owner} or ${other}. Explain beta in its inner block.`]) assert.equal(expandDraft(answered, sources, question).status, 'abstained');
});

test('new field grammar rejects quoted/excluded/incidental/malformed and overlong lists without matching partial tails', () => {
  for (const question of [
    `Do not explain the entire alpha and beta argument definitions of ${owner}.`,
    `Never describe the outer block arguments alpha and beta in ${owner}.`,
    `Explain the label "Describe the outer block arguments alpha and beta in ${owner}".`,
    `The entire alpha and beta definitions of ${owner} are ordinary mentions.`,
    `Describe alpha access and beta audiences as an argument catalog for ${owner}.`,
    `Explain the complete alpha and beta definition details of ${owner}.`,
    `Explain the complete alpha, beta, gamma, delta, epsilon, zeta and eta definitions of ${owner}.`,
    `Describe the outer block arguments alpha, beta, gamma, delta, epsilon, zeta and eta in ${owner}.`,
    `Define alpha, beta, gamma, delta, epsilon, zeta and eta as an argument catalog for ${owner}.`,
    `Describe the outer block arguments alpha,, beta in ${owner}.`,
  ]) assert.deepEqual(fieldCatalogRequests(question), [], question);
  assert.equal(selectionPlan([source], `Do not define beta as an argument catalog. Define alpha as an argument catalog for ${owner}.`).required.length, 1);
});

test('missing, ambiguous, conflicting and same-name scopes abstain; duplicate points deduplicate whole definitions', () => {
  const question = `Explain the entire alpha definition of ${owner}.`;
  assert.equal(selectionPlan([source, { ...source, sourceId: 'C2' }], question).required.length, 1);
  for (const sources of [[fixture('C1', owner, null, ['beta'])], [source, fixture('C2', owner, 'nested')], [source, { ...source, sourceId: 'C2', content: '* `alpha` - Conflicting definition.' }]]) {
    assert.equal(expandDraft(answered, sources, question).status, 'abstained');
  }
  assert.equal(expandDraft(answered, [source], `Explain the entire alpha definition of ${owner} and ${other}.`).status, 'abstained');
  const scoped = [fixture('C1', owner, 'first'), fixture('C2', owner, 'second')];
  const both = `Describe the first block arguments alpha in ${owner}. Describe the second block arguments alpha in ${owner}.`;
  const plan = selectionPlan(scoped, both);
  assert.equal(plan.required.length, 2);
  assert.equal(expandDraft(answered, scoped, both).blocks.length, 2);
  const only = `Describe the first block arguments alpha in ${owner}.`;
  assert.equal(expandDraft({ status: 'answered', selections: ['C2.P1'] }, scoped, only).blocks.length, 1);
});

test('new reservations preserve six-slot wire, overflow abstention, whole warnings/code and atom size errors', () => {
  const six = fixture('C1', owner, null, ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']);
  const q = `Explain the entire alpha, beta, gamma, delta, epsilon and zeta argument definitions of ${owner}.`;
  const wire = new Ajv({ strict: true }).compile(compactSchema([six], q));
  assert.equal(wire({ status: 'answered' }), true); assert.equal(wire({ status: 'answered', selections: [] }), false);
  assert.equal(expandDraft({ status: 'answered' }, [six], q).blocks.length, 6);
  const more = { ...six, content: six.content + '\n\nWarning: preserve this complete warning.\n\n```terraform\nresource "example" "all" {}\n```' };
  assert.equal(expandDraft({ status: 'answered', selections: ['C1.P7'] }, [more], q).status, 'abstained');
  const small = `Explain the entire alpha definition of ${owner}.`;
  const result = expandDraft({ status: 'answered', selections: ['C1.P7', 'C1.P8'] }, [more], small);
  assert.equal(result.blocks.length, 3);
  assert.ok(result.blocks.some(b => b.citations[0].quote === passageChoices([more])[7].text));
  assert.throws(() => selectionPlan([{ ...source, content: '* `alpha` - ' + 'x'.repeat(3800) }], small), /cannot be truncated/);
});

test('selection bump leaves shared document-target bare-field grammar unchanged', () => {
  assert.equal(SELECTION_PROTOCOL, 'source-selections-1.7.0');
  const defs = new Map([['alpha', {}], ['beta', {}]]);
  for (const q of [`Explain the entire alpha and beta argument definitions of ${owner}.`, `Describe the outer block arguments alpha and beta in ${owner}.`, `Define alpha and beta as an argument catalog for ${owner}.`]) assert.deepEqual([...requestedBareFields(q, defs)], []);
});
