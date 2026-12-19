import { isDeepStrictEqual as same } from 'node:util';
import { inspectV7SavedObservation } from './acceptanceV7Audit.js';

const CONTEXT_CHECK = ':saved-context-shape-and-frozen-caps';
const LISTS = ['requestedDocuments', 'requestedAtoms', 'targetedQueries', 'queries', 'sourceOrigins', 'addedPointIds',
  'includedPointIds', 'budgetOmittedPointIds', 'omittedSupplements', 'omittedSupplementPointIds'];

// The shared helper compares this one check with context rule 1.1.0. Repeat the
// same check against the rule version in the v10 lock; keep every other result.
export function boundContextCheck(checks, context, protocol) {
  return checks.map(check => check.name.endsWith(CONTEXT_CHECK) ? { ...check, passed: context?.protocol === protocol
    && same(context.caps, { documents: 2, pointsPerDocument: 3, newPoints: 4 }) && LISTS.every(key => Array.isArray(context[key])) } : check);
}
export function inspectV10SavedObservation(entry, observation, options) {
  const inspected = inspectV7SavedObservation(entry, observation, options);
  return { ...inspected, checks: boundContextCheck(inspected.checks, observation.result?.debug?.answerContext, options.identity.answerContextProtocol) };
}
