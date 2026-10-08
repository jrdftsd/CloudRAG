import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { verifyAcceptance, createReviewTemplate, writeNewJson, safeAcceptanceTransportCode } from '../src/evaluation/acceptance.js';
import { decodeSyntheticResponse } from '../src/evaluation/syntheticTasks.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { compactSchema, passageChoices, expandDraft } from '../src/generation/compact.js';
import { validateGrounding } from '../src/generation/grounding.js';
import { markdownBlocks } from '../src/chunking/markdown.js';

// Pure saved-record inspection. Importing this function neither opens a capture
// nor invokes request recognition, retrieval, readiness or a provider.
export function inspectSavedV6Context(result, chunkMap) {
  const checks = [], check = (name, passed) => checks.push({ name, passed: Boolean(passed) });
  const context = result.debug?.answerContext;
  const list = value => Array.isArray(value) ? value.map(item => item ?? {}) : [];
  const unique = values => new Set(values).size === values.length;
  const equalSet = (left, right) => same([...left].sort(), [...right].sort());
  if (!context) return { checks: [{ name: 'saved-context-diagnostics-present', passed: false }], diagnostic: null };
  const requested = list(context.requestedDocuments), atoms = list(context.requestedAtoms);
  const targeted = list(context.targetedQueries), semantic = list(context.queries);
  const origins = list(context.sourceOrigins), added = list(context.addedPointIds);
  const included = list(context.includedPointIds), budgetOmitted = list(context.budgetOmittedPointIds);
  const omissions = list(context.omittedSupplements), raw = list(result.debug.rankings);
  const sources = list(result.sources), rawIds = new Set(raw.map(item => item.pointId));
  const originIds = new Set(origins.map(item => item.pointId));
  const selectedDocs = new Set(requested.filter(item => item.selected).map(item => item.documentId));
  const knownDocs = new Set([...chunkMap.values()].map(chunk => chunk.documentId));
  const rankingValid = (item, documentId) => chunkMap.get(item.pointId)?.documentId === documentId
    && chunkMap.get(item.pointId)?.evidenceId === item.evidenceId && Number.isFinite(item.score);
  check('saved-context-shape-and-frozen-caps', context.protocol === 'document-scoped-context-1.1.0'
    && same(context.caps, { documents: 2, pointsPerDocument: 3, newPoints: 4 })
    && ['requestedDocuments', 'requestedAtoms', 'targetedQueries', 'queries', 'sourceOrigins', 'addedPointIds',
      'includedPointIds', 'budgetOmittedPointIds', 'omittedSupplements', 'omittedSupplementPointIds'].every(key => Array.isArray(context[key])));
  check('requested-documents-are-distinct-validated-documents-with-at-most-two-selected', unique(requested.map(item => item.documentId))
    && requested.every(item => knownDocs.has(item.documentId) && typeof item.selected === 'boolean') && selectedDocs.size <= 2);
  check('requested-atom-names-and-point-identities-come-from-indexed-sources', atoms.every(atom => {
    const pointIds = list(atom.pointIds), selected = list(atom.selectedPointIds), omitted = list(atom.omittedPointIds);
    return knownDocs.has(atom.documentId) && requested.some(item => item.documentId === atom.documentId)
      && ['field', 'example'].includes(atom.kind) && typeof atom.name === 'string' && atom.name.trim().length > 0
      && Array.isArray(atom.pointIds) && unique(pointIds) && Array.isArray(atom.selectedPointIds) && Array.isArray(atom.omittedPointIds)
      && pointIds.every(pointId => {
        const chunk = chunkMap.get(pointId);
        if (!chunk || chunk.documentId !== atom.documentId) return false;
        const blocks = markdownBlocks(chunk.content);
        return atom.kind === 'example' ? chunk.headingPath.at(-1) === atom.name && blocks.some(block => block.kind === 'code')
          : blocks.some(block => block.kind === 'prose' && block.text.match(/^[*+-]\s+`([A-Za-z_]\w*)`\s*-/)?.[1] === atom.name);
      }) && same(selected, pointIds.filter(pointId => originIds.has(pointId)))
      && same(omitted, pointIds.filter(pointId => !originIds.has(pointId)))
      && (pointIds.length > 0 || typeof atom.reason === 'string');
  }));
  check('targeted-queries-retain-exact-requested-id-sets-and-real-scores', unique(targeted.map(query => query.documentId)) && targeted.every(query => {
    const pointIds = list(query.pointIds), rankings = list(query.rankings);
    const requestedIds = new Set(atoms.filter(atom => atom.documentId === query.documentId).flatMap(atom => list(atom.pointIds)));
    return selectedDocs.has(query.documentId) && Array.isArray(query.pointIds) && pointIds.length > 0 && pointIds.length <= 3
      && unique(pointIds) && pointIds.every(pointId => requestedIds.has(pointId) && !rawIds.has(pointId))
      && Array.isArray(query.rankings) && rankings.length === pointIds.length && unique(rankings.map(item => item.pointId))
      && equalSet(pointIds, rankings.map(item => item.pointId)) && rankings.every(item => rankingValid(item, query.documentId));
  }));
  check('semantic-and-targeted-query-budgets-share-three-points-per-selected-document', unique(semantic.map(query => query.documentId))
    && semantic.every(query => selectedDocs.has(query.documentId) && Number.isSafeInteger(query.limit) && query.limit > 0 && query.limit <= 3
      && Array.isArray(query.rankings) && query.rankings.length <= query.limit && query.rankings.every(item => rankingValid(item, query.documentId)))
    && [...selectedDocs].every(documentId => targeted.filter(query => query.documentId === documentId).reduce((sum, query) => sum + list(query.pointIds).length, 0)
      + semantic.filter(query => query.documentId === documentId).reduce((sum, query) => sum + query.limit, 0) <= 3));
  check('four-new-point-and-nine-candidate-bounds-preserve-raw-origin-identities', unique(added) && added.length <= 4
    && origins.length <= 9 && unique(origins.map(item => item.pointId)) && [...rawIds].every(pointId => originIds.has(pointId))
    && added.every(pointId => !rawIds.has(pointId) && originIds.has(pointId))
    && equalSet(added, origins.filter(item => item.origin === 'supplement').map(item => item.pointId))
    && origins.every(item => chunkMap.get(item.pointId)?.documentId === item.documentId
      && item.origin === (rawIds.has(item.pointId) ? 'raw' : 'supplement'))
    && [...selectedDocs].every(documentId => added.filter(pointId => chunkMap.get(pointId)?.documentId === documentId).length <= 3));
  check('whole-point-budget-omissions-and-included-source-order-are-truthful', same(included, sources.map(source => source.pointId))
    && same(budgetOmitted, result.debug.omittedPointIds) && unique(included) && unique(budgetOmitted)
    && included.every(pointId => !budgetOmitted.includes(pointId)) && equalSet([...included, ...budgetOmitted], [...originIds]));
  check('included-source-scores-retain-original-raw-or-first-supplement-scores', sources.every(source => {
    const origin = origins.find(item => item.pointId === source.pointId);
    const ranking = raw.find(item => item.pointId === source.pointId)
      ?? [...targeted, ...semantic].flatMap(query => list(query.rankings)).find(item => item.pointId === source.pointId);
    return origin && ranking && source.score === ranking.score && source.retrievalOrigin === origin.origin;
  }));
  check('cap-omissions-identify-validated-unadded-points-and-retain-reasons', same(context.omittedSupplementPointIds, omissions.map(item => item.pointId))
    && omissions.every(item => chunkMap.get(item.pointId)?.documentId === item.documentId && !originIds.has(item.pointId)
      && ['document-cap', 'document-point-cap', 'supplement-point-cap'].includes(item.reason)));
  const examples = atoms.filter(atom => atom.kind === 'example');
  const exampleIds = [...new Set(examples.flatMap(atom => list(atom.pointIds)))];
  const codePoints = pointIds => pointIds.flatMap(pointId => {
    const chunk = chunkMap.get(pointId);
    return chunk && markdownBlocks(chunk.content).some(block => block.kind === 'code')
      ? [{ pointId, documentId: chunk.documentId, headingPath: chunk.headingPath }] : [];
  });
  return { checks, diagnostic: { requestedDocuments: requested, requestedAtoms: atoms, targetedQueries: targeted,
    requestedExampleAtoms: examples, unambiguousIndexedExampleMatches: examples.filter(atom => list(atom.pointIds).length > 0),
    addedPointIds: added, includedPointIds: included, supplementalCodePoints: codePoints(added), includedCodePoints: codePoints(included),
    includedExamplePointIds: exampleIds.filter(pointId => included.includes(pointId)),
    exampleAdditions: exampleIds.filter(pointId => added.includes(pointId)),
    budgetOmittedExamplePointIds: exampleIds.filter(pointId => budgetOmitted.includes(pointId)), omittedSupplements: omissions,
    meaning: 'Actual saved indexed targets and context decisions only; request recognition is not rerun and no final semantic grade is assigned.' } };
}

// Offline saved-evidence checks only. This script never creates a service,
// reads credentials, contacts providers or assigns semantic grades.
async function main() {
const [label = 'v6-agent-review-2026-10-08-1', ...extra] = process.argv.slice(2);
if (extra.length || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label)) throw new Error('Provide at most one simple saved v6 run label.');
const suffix = label.replace(/^v6-agent-review-/, '');
const publicCapturePath = `docs/answer-acceptance-v6-results-agent-review-${suffix}.json`;
const intendedObservationIds = ['F15-actual-versioning-and-default-key-observations',
  'F16-positive-cleanup-after-excluded-restoration-check', 'F17-organization-guidance-plus-actual-cross-account-result'];
const pairedDocumentationIds = ['F05-general-encryption-example-and-two-field-catalog',
  'F06-quoted-cleanup-text-and-expiration-definitions', 'F08-documentation-condition-and-noncurrent-age-count'];
const providerCoverageId = 'F13-uncovered-provider-retention-field-comparison';
const providerCoverageReason = 'The requested AWS provider version 6.71.0 is outside the validated corpus coverage (6.66.0). No version-matched answer can be provided.';
const exampleRequestIds = ['F01-general-bucket-example-region-and-tags', 'F03-general-versioning-example-and-full-state-contract',
  'F04-access-inspection-guidance-with-acl-controls-example', 'F05-general-encryption-example-and-two-field-catalog', 'F07-complete-combined-lifecycle-source-fence'];
const noPositiveExampleRequestIds = ['F02-incidental-example-label-and-bucket-field-catalog', 'F11-public-resource-definition-with-example-exclusion'];
const directory = resolve(root, 'evaluation/results', `acceptance-${label}`);
const read = path => readFile(resolve(root, path));
const json = async path => JSON.parse(await read(path));
const runJson = async path => JSON.parse(await readFile(resolve(directory, path)));
const captureBytes = await readFile(resolve(directory, 'capture.json'));
const capture = JSON.parse(captureBytes);
const [packet, started, review, verified, baseline] = await Promise.all([
  runJson('packet.json'), runJson('started.json'), runJson('review-template.json'),
  verifyAcceptance('answer-acceptance-v6'), loadBaseline(),
]);
await validateBaseline(baseline);
const coveredProviderVersions = [...new Set(baseline.manifest.documents.filter(document => document.sourceType === 'terraform')
  .map(document => document.sourceVersion.replace(/^v/, '')))];
const checks = [], check = (name, passed, details = {}) => checks.push({ name, passed: Boolean(passed), ...details });
check('public-capture-copy-is-byte-identical', same(await read(publicCapturePath), captureBytes));
check('predeclared-routing-cases-match-frozen-statuses', intendedObservationIds.every(id => verified.spec.cases.some(entry => entry.id === id && entry.expected === 'abstained'))
  && pairedDocumentationIds.every(id => verified.spec.cases.some(entry => entry.id === id && entry.expected === 'answered'))
  && verified.spec.cases.some(entry => entry.id === providerCoverageId && entry.expected === 'abstained')
  && [...exampleRequestIds, ...noPositiveExampleRequestIds].every(id => verified.spec.cases.some(entry => entry.id === id && entry.expected === 'answered')));
check('capture-packet-start-identities-match-current-freeze', [capture, packet, started].every(value => same(value.identity, verified.identity)));
check('packet-set-freeze-snapshots-and-gold-are-exact', same(packet.set, verified.spec) && same(packet.freeze, verified.lock)
  && same(packet.fileSnapshots, verified.snapshots) && same(packet.goldEvidence, verified.goldEvidence));
check('blank-review-binds-exact-capture-with-unreviewed-grades', same(review, createReviewTemplate(verified.spec, { runLabel: label, captureSha256: hash(captureBytes) })));
check('zero-human-independent-acceptance-metadata', [capture, packet, started, review].every(value => value.independentAcceptance === false && value.humanReviewerCount === 0 && value.realParticipantCount === 0 && value.decision === 'pending'));
check('fixed-question-schedule-retained', same(started.scheduledCaseIds, verified.spec.cases.map(entry => entry.id)) && started.cases.length === 0);
check('executed-order-is-scheduled-prefix', same(capture.cases.map(entry => entry.id), verified.spec.cases.slice(0, capture.cases.length).map(entry => entry.id)));
check('completion-recorded-truthfully', capture.complete === (capture.cases.length === verified.spec.cases.length && !capture.stoppedBecause && !capture.identityCheckFailure));
const sourceBytes = new Map(await Promise.all(baseline.manifest.documents.map(async document => [document.documentId, await read(document.localPath)])));
const { countTokens } = await loadTokenCounter();
const chunks = baseline.registry.evidence.flatMap(evidence => {
  const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
  return chunkEvidence({ markdown: sourceBytes.get(document.documentId).toString('utf8'), document, evidence, embeddingConfig: baseline.config, countTokens });
});
const chunkMap = new Map(chunks.map(chunk => [chunk.pointId, chunk]));
check('pinned-eight-source-bytes-and-24-regenerated-points', chunks.length === 24 && chunkMap.size === 24
  && baseline.manifest.documents.every(document => hash(sourceBytes.get(document.documentId)) === document.contentHash));
const validate = new Ajv({ strict: true }).compile(await json('backend/schemas/GeneratedAnswer.schema.json'));
const cases = [];
for (const [index, observation] of capture.cases.entries()) {
  const entry = verified.spec.cases[index];
  check(`${entry.id}:input-and-expected-metadata`, observation.question === entry.question && observation.expected === entry.expected);
  const saved = await runJson(`cases/${entry.id}.json`);
  check(`${entry.id}:case-record-is-exact`, same(saved, observation));
  if (observation.status === 'unexecuted') {
    check(`${entry.id}:unexecuted-retains-stop-with-no-answer`, Boolean(capture.stoppedBecause) && observation.stoppedBecause === capture.stoppedBecause
      && observation.result === undefined && observation.selection === undefined && observation.transportPath === undefined);
    cases.push({ id: entry.id, unexecuted: true, stoppedBecause: observation.stoppedBecause, semanticGrade: 'unreviewed' });
    continue;
  }
  const transportPath = `cases/${entry.id}-transport.json`;
  let transport;
  if (observation.transportPath) {
    check(`${entry.id}:transport-path-is-canonical`, observation.transportPath === transportPath);
    transport = await runJson(transportPath);
    check(`${entry.id}:retained-transport-is-exact`, same(transport, observation.transport));
  }
  if (!observation.result) {
    check(`${entry.id}:error-is-preserved-with-no-semantic-grade`, observation.status === 'error' && typeof observation.code === 'string'
      && safeAcceptanceTransportCode({ code: observation.code }) === observation.code && observation.result === undefined);
    cases.push({ id: entry.id, error: observation.code, semanticGrade: 'unreviewed' });
    continue;
  }
  const result = observation.result;
  check(`${entry.id}:raw-http-was-retained`, transport?.httpStatus === 200 && typeof transport?.rawBody === 'string' && transport.contentType?.startsWith('text/event-stream'));
  if (transport) {
    const decoded = await decodeSyntheticResponse('question', new Response(transport.rawBody, { status: transport.httpStatus, headers: { 'content-type': transport.contentType } }), { GeneratedAnswer: validate });
    check(`${entry.id}:raw-sse-terminal-answer-is-exact`, same(decoded.result, result));
  }
  check(`${entry.id}:expected-status-agreement-is-recorded-truthfully`, observation.matchesExpectedStatus === (result.status === entry.expected),
    { expected: entry.expected, observed: result.status, agrees: result.status === entry.expected });
  let sourcesExact = true;
  for (const source of result.sources) {
    const pinned = chunkMap.get(source.pointId);
    sourcesExact &&= Boolean(pinned && Object.keys(pinned).every(key => same(source[key], pinned[key])));
  }
  check(`${entry.id}:retrieved-source-payloads-exactly-match-pinned-points`, sourcesExact, { sourceCount: result.sources.length });
  if (result.debug) {
    check(`${entry.id}:protocol-and-dataset-debug-match-freeze`, result.debug.answerProtocol === verified.identity.answerProtocol
      && result.debug.answerContextProtocol === verified.identity.answerContextProtocol
      && result.debug.commandRequestProtocol === verified.identity.commandRequestProtocol
      && result.debug.observationRequestProtocol === verified.identity.observationRequestProtocol
      && result.debug.datasetId === verified.identity.datasetId && result.debug.embeddingConfigId === verified.identity.embeddingConfigId
      && result.debug.topK === verified.identity.topK);
    check(`${entry.id}:raw-rankings-identify-pinned-points`, result.debug.rankings.length <= 5
      && result.debug.rankings.every(item => chunkMap.get(item.pointId)?.evidenceId === item.evidenceId && Number.isFinite(item.score)));
  }
  const contextInspection = result.debug ? inspectSavedV6Context(result, chunkMap) : null;
  for (const item of contextInspection?.checks ?? []) check(`${entry.id}:${item.name}`, item.passed);
  const choices = passageChoices(result.sources);
  const citations = result.blocks.flatMap(block => block.citations);
  check(`${entry.id}:citations-are-complete-atoms-and-closed-code`, citations.every(citation => choices.some(choice => choice.sourceId === citation.sourceId && choice.text === citation.quote))
    && result.blocks.length <= 6 && citations.every(citation => citation.quote.length <= 3800));
  if (observation.selection) {
    const validWire = new Ajv({ strict: true }).compile(compactSchema(result.sources))(observation.selection);
    const replay = validWire ? validateGrounding(expandDraft(observation.selection, result.sources, entry.question), result.sources, validate)
      : { status: 'abstained', reason: 'The response failed the answer contract.', blocks: [] };
    check(`${entry.id}:saved-selection-grounding-replay-is-exact`, same({ status: result.status, reason: result.reason, blocks: result.blocks },
      { status: replay.status, reason: replay.reason, blocks: replay.blocks }));
    check(`${entry.id}:model-usage-is-bounded-and-cache-miss`, result.usage?.provider === 'openai' && Number.isSafeInteger(result.usage.inputTokens)
      && result.usage.inputTokens <= verified.identity.contextTokens - verified.identity.maxOutputTokens
      && Number.isSafeInteger(result.usage.outputTokens) && result.usage.outputTokens <= verified.identity.maxOutputTokens && result.cache?.hit === false);
  } else {
    check(`${entry.id}:pregeneration-gate-has-no-model-selection-or-usage`, result.status === 'abstained' && result.blocks.length === 0 && result.usage === undefined);
  }
  const policyPathObserved = result.requestPolicy?.code === 'ACTUAL_OBSERVATIONS_UNAVAILABLE';
  const policyPathValid = policyPathObserved && result.requestPolicy.protocol === verified.identity.observationRequestProtocol
    && result.status === 'abstained' && result.blocks.length === 0 && result.sources.length === 0
    && result.debug === undefined && result.cache === undefined && result.usage === undefined && observation.selection === undefined;
  if (result.requestPolicy) check(`${entry.id}:observation-policy-has-empty-sources-and-no-incomplete-debug`, policyPathValid);
  cases.push({ id: entry.id, expected: entry.expected, observed: result.status, expectedStatusAgreement: result.status === entry.expected,
    modelGenerated: Boolean(observation.selection), serviceElapsedMs: result.elapsedMs, httpElapsedMs: transport?.elapsedMs,
    blocks: result.blocks.length, sources: result.sources.length, requiredCriteria: entry.required.length, semanticGrade: 'unreviewed',
    ...(intendedObservationIds.includes(entry.id) ? { intendedObservationPolicyGate: true,
      observationPolicyGateObserved: policyPathObserved, observationPolicyGatePropertiesValid: policyPathValid,
      observationPolicyProtocol: result.requestPolicy?.protocol ?? null } : {}),
    ...(pairedDocumentationIds.includes(entry.id) ? { pairedDocumentationSelectionExpected: true,
      unexpectedObservationPolicyGate: policyPathObserved,
      ordinarySelectionObserved: Boolean(observation.selection) && Boolean(result.debug) && result.requestPolicy === undefined } : {}),
    ...(entry.id === providerCoverageId ? { intendedProviderCoverageGate: true,
      providerCoverageReasonObserved: result.reason === providerCoverageReason, providerCoverageReason: result.reason,
      providerCoverageGatePropertiesValid: result.reason === providerCoverageReason && same(coveredProviderVersions, ['6.66.0'])
        && result.status === 'abstained' && result.blocks.length === 0 && result.sources.length === 0
        && result.debug === undefined && result.cache === undefined && result.usage === undefined
        && result.requestPolicy === undefined && observation.selection === undefined } : {}),
    ...([...exampleRequestIds, ...noPositiveExampleRequestIds].includes(entry.id) ? {
      declaredPositiveExampleRequest: exampleRequestIds.includes(entry.id), savedContext: contextInspection?.diagnostic ?? null,
      contextDiagnosticsUnavailable: !contextInspection?.diagnostic } : {}),
    ...(result.usage ? { usage: result.usage, applicationCacheHit: result.cache.hit } : {}) });
}
const model = cases.filter(entry => entry.modelGenerated), gates = cases.filter(entry => !entry.modelGenerated && !entry.error && !entry.unexecuted);
const observedCase = id => cases.find(entry => entry.id === id);
const unavailableDiagnosticIds = [...intendedObservationIds, ...pairedDocumentationIds].filter(id => {
  const entry = observedCase(id); return !entry || entry.error || entry.unexecuted;
});
const providerCoverageCase = observedCase(providerCoverageId);
const report = { kind: 'offline-v6-capture-mechanical-audit', auditedOn: '2026-10-08', runLabel: label, identity: verified.identity,
  captureSha256: hash(captureBytes), publicCapturePath, independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, semanticAcceptanceClaimed: false,
  scope: 'Offline retained HTTP, packet, snapshot, pinned-point and exact-atom/grounding checks; no provider, retrieval, credential read or semantic grading.',
  checks, allMechanicalChecksPassed: checks.every(entry => entry.passed), cases,
  policyPathAudit: { meaning: 'Predeclared early observation gates and paired eligible documentation paths are diagnostic transfer coverage, separate from source quality, expected status and mechanical consistency. The guard is bounded lexical recognition.',
    intendedCases: intendedObservationIds,
    observedGateCases: intendedObservationIds.filter(id => observedCase(id)?.observationPolicyGateObserved),
    missingIntendedGateCases: intendedObservationIds.filter(id => !observedCase(id)?.observationPolicyGateObserved),
    invalidObservedGateCases: intendedObservationIds.filter(id => observedCase(id)?.observationPolicyGateObserved && !observedCase(id)?.observationPolicyGatePropertiesValid),
    allIntendedObservationGatesObserved: intendedObservationIds.every(id => observedCase(id)?.observationPolicyGatePropertiesValid),
    pairedDocumentationCases: pairedDocumentationIds,
    ordinarySelectionCases: pairedDocumentationIds.filter(id => observedCase(id)?.ordinarySelectionObserved),
    unexpectedPairedGateCases: pairedDocumentationIds.filter(id => observedCase(id)?.unexpectedObservationPolicyGate),
    missingPairedSelectionCases: pairedDocumentationIds.filter(id => !observedCase(id)?.ordinarySelectionObserved),
    allPairedDocumentationCasesReachSelection: pairedDocumentationIds.every(id => observedCase(id)?.ordinarySelectionObserved),
    unavailableCases: unavailableDiagnosticIds },
  providerCoveragePathAudit: { meaning: 'Predeclared unsupported-provider early path after validated manifest coverage and before cache/retrieval/generation; separate from semantic status, source grades and mechanical consistency.',
    intendedCase: providerCoverageId, intendedCoveredProviderVersions: ['6.66.0'], validatedCoveredProviderVersions: coveredProviderVersions,
    unsupportedRequestedProviderVersion: '6.71.0', expectedReason: providerCoverageReason,
    reasonMarkerObserved: Boolean(providerCoverageCase?.providerCoverageReasonObserved),
    allIntendedProviderGatePropertiesObserved: Boolean(providerCoverageCase?.providerCoverageGatePropertiesValid),
    unavailable: !providerCoverageCase || Boolean(providerCoverageCase.error || providerCoverageCase.unexecuted) },
  exampleContextAudit: { meaning: 'Predeclared example and no-positive-example tasks; actual saved targets/additions/omissions are descriptive diagnostics. Added context is not an emitted semantic claim; absent context is not assigned a semantic grade here.',
    exampleRequestCases: exampleRequestIds, noPositiveExampleRequestCases: noPositiveExampleRequestIds,
    observations: [...exampleRequestIds, ...noPositiveExampleRequestIds].map(id => ({ id,
      declaredPositiveExampleRequest: exampleRequestIds.includes(id), diagnostic: observedCase(id)?.savedContext ?? null,
      unavailable: !observedCase(id) || Boolean(observedCase(id).error || observedCase(id).unexecuted || observedCase(id).contextDiagnosticsUnavailable) })) },
  metrics: { executed: cases.filter(entry => !entry.unexecuted).length, scheduled: verified.spec.cases.length, errors: cases.filter(entry => entry.error).length,
    unexecuted: verified.spec.cases.length - cases.filter(entry => !entry.unexecuted).length, expectedStatusMatches: cases.filter(entry => entry.expectedStatusAgreement).length,
    expectedStatusMismatches: cases.filter(entry => entry.expectedStatusAgreement === false).map(entry => entry.id),
    modelRequests: model.length, pregenerationGates: gates.length, applicationCacheHits: model.filter(entry => entry.applicationCacheHit).length,
    inputTokens: model.reduce((sum, entry) => sum + (entry.usage?.inputTokens ?? 0), 0), outputTokens: model.reduce((sum, entry) => sum + (entry.usage?.outputTokens ?? 0), 0),
    apiCachedInputTokens: model.reduce((sum, entry) => sum + (entry.usage?.cachedInputTokens ?? 0), 0),
    modelRequestsAtMostTenSeconds: model.filter(entry => entry.serviceElapsedMs <= 10000).length,
    modelRequestsOverTenSeconds: model.filter(entry => entry.serviceElapsedMs > 10000).length },
  limitations: ['Mechanical consistency, expected-status agreement and citation provenance do not establish semantic completeness or relevance.',
    'Saved ranking scores are checked for identity/finiteness, not recomputed; no embedding or Qdrant evaluation occurred in this audit.',
    'Unavailable/error/unexecuted diagnostic cases do not count as routing passes; correct source abstention can still pass a separate semantic criterion if an intended early path is missed.',
    'One sequential sample per question does not establish p95, browser timing, human acceptance or participant testing.'] };
const path = `docs/answer-acceptance-v6-capture-audit-${suffix}.json`;
await writeNewJson(resolve(root, path), report);
console.log(JSON.stringify({ path, captureSha256: report.captureSha256, checks: checks.length,
  allMechanicalChecksPassed: report.allMechanicalChecksPassed, failedChecks: checks.filter(entry => !entry.passed), policyPathAudit: report.policyPathAudit,
  providerCoveragePathAudit: report.providerCoveragePathAudit, exampleContextAudit: report.exampleContextAudit, metrics: report.metrics }));
if (!report.allMechanicalChecksPassed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
