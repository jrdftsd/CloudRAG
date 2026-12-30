import Ajv from 'ajv/dist/2020.js';
import { isDeepStrictEqual as same } from 'node:util';
import { inspectV12SavedObservation } from './acceptanceV12Audit.js';
import { summarizeV7Diagnostics } from './acceptanceV7Audit.js';
import { compactSchema, expandDraft } from '../generation/compact.js';
import { validateGrounding } from '../generation/grounding.js';
import { exampleOnlyReason } from '../generation/answerCheck.js';

const NOT_ANSWERED = 'The passages found don\'t answer this question.';
const declined = reason => ({ status: 'abstained', reason, blocks: [] });

// v13 measures the first app version that checks the chosen passages before
// showing them. Replay the saved choice through that step as well.
function replay(question, selection, result, validateAnswer) {
  if (!new Ajv({ strict: true }).compile(compactSchema(result.sources, question))(selection)) {
    return { answer: declined('The response failed the answer contract.'), checked: false, declinedBy: 'model' };
  }
  const { status, reason, blocks } = validateGrounding(expandDraft(selection, result.sources, question), result.sources, validateAnswer);
  if (status !== 'answered') return { answer: { status, reason, blocks }, checked: false, declinedBy: 'model' };
  const exampleOnly = exampleOnlyReason(question, blocks);
  if (exampleOnly) return { answer: declined(exampleOnly), checked: false, declinedBy: 'example-only' };
  return { answer: result.debug.answerCheck?.verdict === 'not_answered' ? declined(NOT_ANSWERED) : { status, reason, blocks }, checked: true, declinedBy: 'answer-check' };
}
const count = value => Number.isSafeInteger(value) && value > 0;
const completeCheck = (record, identity) => ['answered', 'not_answered'].includes(record?.verdict) && record.usage?.provider === 'openai'
  && count(record.usage.inputTokens) && record.usage.inputTokens <= identity.contextTokens - identity.maxOutputTokens
  && count(record.usage.outputTokens) && record.usage.outputTokens <= identity.maxOutputTokens;

export function inspectV13SavedObservation(entry, observation, options) {
  const inspected = inspectV12SavedObservation(entry, observation, options), { result, selection } = observation;
  if (!result?.debug) return inspected;
  const outcome = selection === undefined ? { checked: false } : replay(entry.question, selection, result, options.validateAnswer);
  const record = result.debug.answerCheck, shown = { status: result.status, reason: result.reason, blocks: result.blocks };
  const checks = inspected.checks.map(check => check.name === `${entry.id}:saved-selector-grounding-replay-is-exact`
    ? { ...check, passed: same(shown, outcome.answer) } : check);
  checks.push({ name: `${entry.id}:answer-check-version-matches-lock`, passed: result.debug.answerCheckProtocol === options.identity.answerCheckProtocol },
    { name: `${entry.id}:answer-check-record-matches-the-answer`, passed: outcome.checked ? completeCheck(record, options.identity) : record === undefined });
  return { checks, diagnostic: { ...inspected.diagnostic, ...(record ? { answerCheck: record } : {}),
    ...(outcome.declinedBy && result.status === 'abstained' ? { declinedBy: outcome.declinedBy } : {}) } };
}

/** Totals for the run. Each answer can take two OpenAI requests. */
export function v13Metrics(cases) {
  const noRoutes = { intendedObservationCases: [], pairedDocumentationCases: [], providerCoverageCases: [], positiveExampleCases: [], noPositiveExampleCases: [] };
  const { metrics } = summarizeV7Diagnostics(cases, noRoutes, []), checks = cases.flatMap(entry => entry.answerCheck ? [entry.answerCheck.usage] : []);
  const add = (total, key) => checks.reduce((sum, usage) => sum + usage[key], total);
  return { ...metrics, answerCheckRequests: checks.length, openAiRequests: metrics.modelRequests + checks.length,
    inputTokens: add(metrics.inputTokens, 'inputTokens'), outputTokens: add(metrics.outputTokens, 'outputTokens') };
}
