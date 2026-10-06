import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { verifyAcceptance, createReviewTemplate, writeNewJson } from '../src/evaluation/acceptance.js';
import { decodeSyntheticResponse } from '../src/evaluation/syntheticTasks.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { compactSchema, passageChoices, expandDraft } from '../src/generation/compact.js';
import { validateGrounding } from '../src/generation/grounding.js';

// Offline saved-evidence checks only. This script never creates a service,
// reads credentials, contacts providers or assigns semantic grades.
const [label, ...extra] = process.argv.slice(2);
if (extra.length || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) throw new Error('Provide one simple saved v4 run label.');
const directory = resolve(root, 'evaluation/results', `acceptance-${label}`);
const read = path => readFile(resolve(root, path));
const json = async path => JSON.parse(await read(path));
const runJson = async path => JSON.parse(await readFile(resolve(directory, path)));
const captureBytes = await readFile(resolve(directory, 'capture.json'));
const capture = JSON.parse(captureBytes);
const [packet, started, review, verified, baseline] = await Promise.all([
  runJson('packet.json'), runJson('started.json'), runJson('review-template.json'),
  verifyAcceptance('answer-acceptance-v4'), loadBaseline(),
]);
await validateBaseline(baseline);
const checks = [], check = (name, passed, details = {}) => checks.push({ name, passed: Boolean(passed), ...details });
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
  }
  if (!observation.result) {
    check(`${entry.id}:error-is-preserved-with-no-semantic-grade`, observation.status === 'error' && typeof observation.code === 'string');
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
    if (result.requestPolicy) check(`${entry.id}:observation-policy-has-empty-sources-and-no-incomplete-debug`, result.requestPolicy.protocol === verified.identity.observationRequestProtocol
      && result.requestPolicy.code === 'ACTUAL_OBSERVATIONS_UNAVAILABLE' && result.sources.length === 0 && result.debug === undefined);
  }
  cases.push({ id: entry.id, expected: entry.expected, observed: result.status, expectedStatusAgreement: result.status === entry.expected,
    modelGenerated: Boolean(observation.selection), serviceElapsedMs: result.elapsedMs, httpElapsedMs: transport?.elapsedMs,
    blocks: result.blocks.length, sources: result.sources.length, requiredCriteria: entry.required.length, semanticGrade: 'unreviewed',
    ...( /^D(?:15|16|17)-/.test(entry.id) ? { intendedObservationPolicyGate: true,
      observationPolicyGateObserved: result.requestPolicy?.code === 'ACTUAL_OBSERVATIONS_UNAVAILABLE',
      observationPolicyProtocol: result.requestPolicy?.protocol ?? null } : {}),
    ...(result.usage ? { usage: result.usage, applicationCacheHit: result.cache.hit } : {}) });
}
const model = cases.filter(entry => entry.modelGenerated), gates = cases.filter(entry => !entry.modelGenerated && !entry.error && !entry.unexecuted);
const suffix = label.replace(/^v4-agent-review-/, '');
const report = { kind: 'offline-v4-capture-mechanical-audit', runLabel: label, identity: verified.identity,
  captureSha256: hash(captureBytes), independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, semanticAcceptanceClaimed: false,
  scope: 'Offline retained HTTP, packet, snapshot, pinned-point and exact-atom/grounding checks; no provider, retrieval, credential read or semantic grading.',
  checks, allMechanicalChecksPassed: checks.every(entry => entry.passed), cases,
  policyPathAudit: { meaning: 'Predeclared intended observation-gate paths are diagnostic transfer coverage, separate from source quality. The guard is bounded lexical recognition.',
    intendedCases: cases.filter(entry => entry.intendedObservationPolicyGate).map(entry => entry.id),
    observedGateCases: cases.filter(entry => entry.intendedObservationPolicyGate && entry.observationPolicyGateObserved).map(entry => entry.id),
    missingIntendedGateCases: cases.filter(entry => entry.intendedObservationPolicyGate && !entry.observationPolicyGateObserved).map(entry => entry.id),
    allIntendedObservationGatesObserved: cases.filter(entry => entry.intendedObservationPolicyGate).length === 3
      && cases.filter(entry => entry.intendedObservationPolicyGate).every(entry => entry.observationPolicyGateObserved) },
  metrics: { executed: cases.filter(entry => !entry.unexecuted).length, scheduled: verified.spec.cases.length, errors: cases.filter(entry => entry.error).length,
    unexecuted: verified.spec.cases.length - cases.filter(entry => !entry.unexecuted).length, expectedStatusMatches: cases.filter(entry => entry.expectedStatusAgreement).length,
    expectedStatusMismatches: cases.filter(entry => entry.expectedStatusAgreement === false).map(entry => entry.id),
    modelRequests: model.length, pregenerationGates: gates.length, applicationCacheHits: model.filter(entry => entry.applicationCacheHit).length,
    inputTokens: model.reduce((sum, entry) => sum + entry.usage.inputTokens, 0), outputTokens: model.reduce((sum, entry) => sum + entry.usage.outputTokens, 0),
    apiCachedInputTokens: model.reduce((sum, entry) => sum + (entry.usage.cachedInputTokens ?? 0), 0),
    modelRequestsAtMostTenSeconds: model.filter(entry => entry.serviceElapsedMs <= 10000).length,
    modelRequestsOverTenSeconds: model.filter(entry => entry.serviceElapsedMs > 10000).length },
  limitations: ['Mechanical consistency, expected-status agreement and citation provenance do not establish semantic completeness or relevance.',
    'Saved ranking scores are checked for identity/finiteness, not recomputed; no embedding or Qdrant evaluation occurred in this audit.',
    'One sequential sample per question does not establish p95, browser timing, human acceptance or participant testing.'] };
const path = `docs/answer-acceptance-v4-capture-audit-${suffix}.json`;
await writeNewJson(resolve(root, path), report);
console.log(JSON.stringify({ path, captureSha256: report.captureSha256, checks: checks.length,
  allMechanicalChecksPassed: report.allMechanicalChecksPassed, failedChecks: checks.filter(entry => !entry.passed), metrics: report.metrics }));
if (!report.allMechanicalChecksPassed) process.exitCode = 1;
