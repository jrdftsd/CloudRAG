import { inspectV10SavedObservation } from './acceptanceV10Audit.js';
import { providerVersionReason, requiredSourceReason } from '../generation/grounding.js';
import { missingSubjectReason } from '../generation/subjectRequest.js';
import { isFinalScopeRefusal, scopeReason } from '../generation/scopeRequest.js';

// v12 measures the first app version that can refuse after searching. Name the
// step that refused, and check that the saved reason is the one that step gives.
function refusal(question, result, documents) {
  if (result.usage) return result.status === 'abstained' ? { declinedBy: 'model' } : { declinedBy: null };
  if (result.requestPolicy) return { declinedBy: 'observation-request' }; // The shared checks cover this one.
  if (result.debug) {
    const required = requiredSourceReason(question, result.sources), subject = missingSubjectReason(question, result.sources);
    return { declinedBy: required ? 'required-source' : subject ? 'subject-request' : 'no-sources',
      reason: required ?? subject ?? 'No usable evidence was retrieved.' };
  }
  const scoped = scopeReason(question);
  if (scoped && result.reason === scoped) return { declinedBy: isFinalScopeRefusal(question) ? 'first-check' : 'second-look', reason: scoped };
  return { declinedBy: 'provider-version', reason: providerVersionReason(question, documents) };
}

export function inspectV12SavedObservation(entry, observation, options) {
  const inspected = inspectV10SavedObservation(entry, observation, options), { result } = observation;
  if (!result) return inspected;
  const checks = [...inspected.checks], { declinedBy, reason } = refusal(entry.question, result, options.documents ?? []);
  if (result.debug) checks.push({ name: `${entry.id}:subject-rule-version-matches-lock`,
    passed: result.debug.subjectRequestProtocol === options.identity.subjectRequestProtocol });
  if (reason !== undefined) checks.push({ name: `${entry.id}:pre-model-refusal-reason-replays-exactly`, passed: result.reason === reason });
  return { checks, diagnostic: { ...inspected.diagnostic, declinedBy } };
}
