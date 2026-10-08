import Ajv from 'ajv/dist/2020.js';
import { isDeepStrictEqual as same } from 'node:util';
import { compactSchema, passageChoices, selectionPlan, expandDraft } from '../generation/compact.js';
import { validateGrounding } from '../generation/grounding.js';
import { inspectSavedV6Context } from '../../scripts/auditAnswerAcceptanceV6.js';

// Saved-record replay only, never a pre-freeze question probe. The unchanged
// context 1.1 inspector is reused; selector 1.3 needs the actual saved question
// to validate its reserved passages and status-only wire schema.
export function inspectV7SavedObservation(entry, observation, { identity, chunkMap, validateAnswer } = {}) {
  const checks = [], check = (name, passed) => checks.push({ name: `${entry.id}:${name}`, passed: Boolean(passed) });
  const result = observation.result;
  const diagnostic = { id: entry.id, semanticGrade: 'unreviewed' };
  if (!result) return { checks, diagnostic: { ...diagnostic, error: observation.code,
    unexecuted: observation.status === 'unexecuted' } };
  check('full-validated-service-timing', Number.isFinite(result.elapsedMs) && result.elapsedMs >= 0
    && observation.serverElapsedMs === result.elapsedMs
    && Number.isFinite(observation.transport?.elapsedMs) && observation.transport.elapsedMs >= result.elapsedMs);
  check('status-match-recorded-without-a-semantic-grade', observation.matchesExpectedStatus === (result.status === entry.expected));
  check('actual-source-payloads-match-pinned-points', result.sources.every(source => {
    const point = chunkMap.get(source.pointId);
    return point && Object.keys(point).every(key => same(point[key], source[key]));
  }));
  const choices = passageChoices(result.sources), citations = result.blocks.flatMap(block => block.citations);
  check('complete-atoms-and-six-block-bound', result.blocks.length <= 6 && citations.every(citation => citation.quote.length <= 3800
    && choices.some(choice => choice.sourceId === citation.sourceId && choice.text === citation.quote)));
  let contextInspection = null, plan = null;
  if (result.debug) {
    check('protocols-and-dataset-match-freeze', ['answerProtocol', 'answerContextProtocol', 'commandRequestProtocol',
      'observationRequestProtocol', 'datasetId', 'embeddingConfigId', 'topK'].every(key => result.debug[key] === identity[key]));
    check('raw-top-five-retains-pinned-identities-and-real-scores', Array.isArray(result.debug.rankings) && result.debug.rankings.length <= 5
      && result.debug.rankings.every(item => chunkMap.get(item.pointId)?.evidenceId === item.evidenceId && Number.isFinite(item.score)));
    contextInspection = inspectSavedV6Context(result, chunkMap);
    for (const item of contextInspection.checks) check(item.name, item.passed);
    plan = selectionPlan(result.sources, entry.question);
    const offered = new Set([...plan.selectable, ...plan.required].map(choice => choice.selectionId));
    check('reserved-excluded-and-unresolved-atoms-match-saved-diagnostics', same(result.debug.serverIncludedPassageIds, plan.required.map(choice => choice.selectionId))
      && same(result.debug.unresolvedPassageRequests, plan.unresolved)
      && same(result.debug.selectionOmittedPassageIds, choices.filter(choice => !offered.has(choice.selectionId)).map(choice => choice.selectionId)));
  }
  if (observation.selection !== undefined) {
    const wire = compactSchema(result.sources, entry.question);
    const validWire = new Ajv({ strict: true }).compile(wire)(observation.selection);
    check('saved-selector-wire-is-strict-and-question-bound', validWire);
    const replay = validWire ? validateGrounding(expandDraft(observation.selection, result.sources, entry.question), result.sources, validateAnswer)
      : { status: 'abstained', reason: 'The response failed the answer contract.', blocks: [] };
    check('saved-selector-grounding-replay-is-exact', same({ status: result.status, reason: result.reason, blocks: result.blocks },
      { status: replay.status, reason: replay.reason, blocks: replay.blocks }));
    const usage = result.usage;
    check('authoritative-hosted-usage-and-fresh-application-cache', usage?.provider === 'openai'
      && Number.isSafeInteger(usage.inputTokens) && usage.inputTokens > 0
      && usage.inputTokens <= identity.contextTokens - identity.maxOutputTokens
      && usage.inputTokens <= result.debug?.estimatedInputTokenUpperBound
      && result.debug?.inputTokens === usage.inputTokens
      && Number.isSafeInteger(usage.outputTokens) && usage.outputTokens >= 0 && usage.outputTokens <= identity.maxOutputTokens
      && Number.isSafeInteger(usage.cachedInputTokens) && usage.cachedInputTokens >= 0 && usage.cachedInputTokens <= usage.inputTokens
      && Number.isFinite(usage.durationMs) && usage.durationMs >= 0 && usage.durationMs <= result.elapsedMs
      && result.cache?.hit === false);
  } else {
    check('gate-has-no-model-selection-or-usage', result.status === 'abstained' && result.blocks.length === 0
      && result.usage === undefined && result.cache === undefined);
  }
  const observationPolicyObserved = result.requestPolicy?.code === 'ACTUAL_OBSERVATIONS_UNAVAILABLE';
  const emptyEarlyGate = result.status === 'abstained' && result.blocks.length === 0 && result.sources.length === 0
    && result.debug === undefined && result.cache === undefined && result.usage === undefined && observation.selection === undefined;
  const observationPolicyValid = observationPolicyObserved && emptyEarlyGate
    && result.requestPolicy.protocol === identity.observationRequestProtocol;
  if (result.requestPolicy) check('observation-policy-is-empty-before-retrieval-and-generation', observationPolicyValid);
  return { checks, diagnostic: { ...diagnostic, expected: entry.expected, observed: result.status,
    expectedStatusAgreement: result.status === entry.expected, modelGenerated: observation.selection !== undefined,
    statusOnlyWire: observation.selection !== undefined && same(Object.keys(observation.selection), ['status']),
    serviceElapsedMs: result.elapsedMs, httpElapsedMs: observation.transport?.elapsedMs,
    applicationCacheHit: result.cache?.hit ?? false, apiCachedInputTokens: result.usage?.cachedInputTokens ?? 0,
    ...(result.usage ? { usage: result.usage } : {}), blocks: result.blocks.length, sources: result.sources.length,
    observationPolicyObserved, observationPolicyValid, ordinarySelectionObserved: observation.selection !== undefined && !result.requestPolicy,
    emptyEarlyGate, reason: result.reason, savedContext: contextInspection?.diagnostic ?? null,
    serverIncludedPassageIds: result.debug?.serverIncludedPassageIds ?? [],
    selectionOmittedPassageIds: result.debug?.selectionOmittedPassageIds ?? [],
    unresolvedPassageRequests: result.debug?.unresolvedPassageRequests ?? [],
    reservedPassageCount: plan?.required.length ?? 0 } };
}

export function summarizeV7Diagnostics(cases, routes, coveredProviderVersions) {
  const find = id => cases.find(entry => entry.id === id);
  const available = entry => entry && !entry.error && !entry.unexecuted;
  const diagnostic = (ids, predicate) => ({ intendedCases: ids,
    passingCases: ids.filter(id => available(find(id)) && predicate(find(id))),
    missingCases: ids.filter(id => available(find(id)) && !predicate(find(id))),
    unavailableCases: ids.filter(id => !available(find(id))) });
  const model = cases.filter(entry => entry.modelGenerated), observed = cases.filter(available);
  return {
    policyPathAudit: diagnostic(routes.intendedObservationCases, entry => entry.observationPolicyValid),
    pairedDocumentationAudit: diagnostic(routes.pairedDocumentationCases, entry => entry.ordinarySelectionObserved),
    providerCoveragePathAudit: { validatedCoveredProviderVersions: coveredProviderVersions,
      ...diagnostic(routes.providerCoverageCases, entry => entry.emptyEarlyGate && !entry.observationPolicyObserved
        && entry.reason?.includes(`outside the validated corpus coverage (${coveredProviderVersions.join(', ')})`)) },
    exampleContextAudit: { positiveExampleCases: routes.positiveExampleCases, noPositiveExampleCases: routes.noPositiveExampleCases,
      observations: [...new Set([...routes.positiveExampleCases, ...routes.noPositiveExampleCases])].map(id => ({ id,
        declaredPositiveExampleRequest: routes.positiveExampleCases.includes(id), diagnostic: find(id)?.savedContext ?? null })) },
    metrics: { scheduled: cases.length, executed: cases.filter(entry => !entry.unexecuted).length,
      errors: cases.filter(entry => entry.error).length, unexecuted: cases.filter(entry => entry.unexecuted).length,
      expectedStatusMatches: observed.filter(entry => entry.expectedStatusAgreement).length,
      expectedStatusMismatches: observed.filter(entry => entry.expectedStatusAgreement === false).map(entry => entry.id),
      modelRequests: model.length, statusOnlyModelRequests: model.filter(entry => entry.statusOnlyWire).length,
      pregenerationGates: observed.filter(entry => !entry.modelGenerated).length,
      applicationCacheHits: model.filter(entry => entry.applicationCacheHit).length,
      inputTokens: model.reduce((sum, entry) => sum + (entry.usage?.inputTokens ?? 0), 0),
      outputTokens: model.reduce((sum, entry) => sum + (entry.usage?.outputTokens ?? 0), 0),
      apiCachedInputTokens: model.reduce((sum, entry) => sum + entry.apiCachedInputTokens, 0),
      modelRequestsAtMostTenSeconds: model.filter(entry => entry.serviceElapsedMs <= 10000).length,
      modelRequestsOverTenSeconds: model.filter(entry => entry.serviceElapsedMs > 10000).map(entry => entry.id) },
  };
}
