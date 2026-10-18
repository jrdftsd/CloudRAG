export const OBSERVATION_REQUEST_PROTOCOL = 'observation-request-1.4.0';

const reason = 'This documentation-only chat cannot verify actual deployed state or live results. Pinned documentation and user-supplied settings do not establish current bucket access, key permissions, or observed outcomes.';

const resourceContext = /\b(?:s3|buckets?|kms|aws_s3_[a-z_]+)\b/i;
const actualCue = /\b(?:actual|actually|live|deployed|effective|currently|now|today|in\s+(?:aws|production)|right\s+now)\b/i;
const ownedAsset = /\b(?:my|our|your|this|that|its|their)\s+(?:[a-z0-9_.-]+\s+){0,3}(?:buckets?|objects?|keys?|deployment|environment)\b/i;
const namedAsset = /\b(?:buckets?|objects?|(?:kms\s+)?keys?)\s+(?:named|called)\s+\S+|\b(?:named|deployed|production|live)\s+(?:s3\s+)?(?:buckets?|objects?|keys?)\b|\b(?:s3\s+)?bucket\s+[a-z0-9]+(?:[-._][a-z0-9]+)+\b/i;
const statePredicate = /\b(?:private|public|encrypted|enabled|suspended|disabled|usable|working|accessible|safe)\b/i;
const permissionPredicate = /\b(?:allow|allows|permit|permits|accept|accepts|deny|denies|block|blocks|prevent|prevents|let|lets)\b[\s\S]*\b(?:uploads?|uploading|access|writes?|writing|reads?|reading|objects?)\b/i;
const directAccessPredicate = /\bcan\s+(?:currently\s+)?(?:read|write|access)\b/i;
const outcomePredicate = /\b(?:succeed(?:ed|s)?|recover(?:ed|y)?|restor(?:e|ed)|delet(?:e|ed|ion)|clean(?:ed|up)|remov(?:e|ed|al))\b/i;
const actualStateNoun = /\b(?:actual|live|deployed|effective)\s+(?:(?:bucket|s3|object|kms|key|public|private|current|access|encryption|versioning|lifecycle)\s+){0,4}(?:state|status|settings|configuration|result|outcome|access|privacy|permissions?|cleanup|recovery)\b(?:\s+(?:verdict|assessment|check|result))?/i;
const imperative = /^(?:please\s+)?(?:verify|confirm|check|determine|report|give|show|tell\s+me|establish|prove|assess|infer|predict)\b/i;
const confirmation = /^(?:please\s+)?(?:verify|confirm|check|determine|establish|prove|assess|infer|predict)\b/i;
const conditionExplanation = /^(?:please\s+)?(?:verify|confirm|check|determine|establish|prove|assess|infer|predict)\s+(?:which|what)\s+(?:(?:the|documented|s3|aws|terraform)\s+){0,3}conditions?\b/i;
const negativeRequest = /^(?:please\s+)?(?:do\s+not|don't|don’t|never)\s+(?:verify|confirm|check|determine|report|give|show|tell|establish|prove|assess|infer|predict)\b/i;
const negativeNounPrefix = /\b(?:not|no|without|rather\s+than|instead\s+of)\s+(?:(?:an?|the|any)\s+)?$/i;
const listContinuation = /^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or)\s+)(?:(?:an?|the|any)\s+)?$/i;
const stateQuery = /^(?:what|which)\s+(?:is|are)\b[\s\S]*\b(?:state|status|settings|configuration|result|outcome|access|privacy|permissions?)\b/i;

// Recognize one clause-head alternative/independent marker followed by a supported
// verification verb. Keep negation/procedural heads intact; arbitrary prose and
// 'instead of' are not rewritten as requests.
const alternativeRequestPrefix = /^(?:instead|independently)(?:,\s*|\s+)(?=(?:please\s+)?(?:(?:do\s+not|don't|don’t|never)\s+)?(?:verify|confirm|check|determine|establish|prove|assess|infer|predict)\b)/i;

function requestsActualNoun(clause) {
  let previous;
  for (const mention of clause.matchAll(new RegExp(actualStateNoun.source, 'gi'))) {
    const excluded = negativeNounPrefix.test(clause.slice(0, mention.index))
      || Boolean(previous?.excluded && listContinuation.test(clause.slice(previous.end, mention.index)));
    if (!excluded) return true;
    previous = { excluded, end: mention.index + mention[0].length };
  }
  return false;
}

function requestClauses(question) {
  // A quoted sentence explicitly being interpreted is data. Quotes elsewhere
  // are retained: quoting a resource name must not exempt an actual request.
  let text = question;
  if (/\b(?:explain|interpret|define|what\s+does|what\s+do)\b/i.test(text)) {
    text = text.replace(/"[^"\n]*"|“[^”\n]*”|'[^'\n]*'/g, (quote, offset) =>
      /\b(?:sentence|phrase|wording|quotation|example\s+question)\s*:?\s*$/i.test(text.slice(0, offset)) ? ' [quoted wording] ' : quote);
  }
  // Split only coordinated requests, not lists of absent input. A negative
  // request never cancels an independent positive request in another clause.
  // A period within a lexical token (filename, dotted identifier or version)
  // is not a sentence boundary. Sentence-final periods still split requests.
  return text.split(/[;!?\n]|(?<![A-Za-z0-9_])\.|\.(?![A-Za-z0-9_])|(?:,\s*)?\b(?:but|and\s+then|then|and)\s+(?=(?:independently(?:,\s*|\s+))?(?:please\s+)?(?:is|are|does|do|can|will|has|have|did|was|were|what|which|verify|confirm|check|determine|report|give|show|tell|establish|prove|assess|infer|predict)\b)/i)
    .map(clause => clause.trim()).filter(Boolean);
}

export function observationRequestReason(question) {
  if (!resourceContext.test(question)) return null;
  let ownedAntecedent = false;
  for (let clause of requestClauses(question)) {
    const directAsset = ownedAsset.test(clause) || namedAsset.test(clause);
    // Only a preceding explicit owned/named asset supports these bare pronouns
    // or possessive filenames. Generic source examples do not create ownership.
    const referencedAsset = ownedAntecedent && /\b(?:it|they|its\s+(?:(?:newly|recently)\s+)?(?:uploaded\s+)?[a-z0-9_-]+(?:\.[a-z0-9_-]+)+)\b/i.test(clause);
    ownedAntecedent ||= directAsset;
    clause = clause.replace(alternativeRequestPrefix, '');
    if (negativeRequest.test(clause)) continue;
    if (conditionExplanation.test(clause)) {
      // Asking which source conditions apply is procedural, not an assertion
      // that a named resource meets them. A coordinated actual verification
      // remains active rather than inheriting the procedural exemption.
      const verification = clause.match(/\b(?:and|but)\s+(?:also\s+)?whether\s+([\s\S]+)/i);
      if (!verification) continue;
      clause = `confirm whether ${verification[1]}`;
    }
    const asset = directAsset || referencedAsset;
    if (imperative.test(clause) && (requestsActualNoun(clause)
      || (confirmation.test(clause) && asset && (statePredicate.test(clause) || permissionPredicate.test(clause) || directAccessPredicate.test(clause) || outcomePredicate.test(clause))))) return reason;
    const requestedState = /^(?:is|are|was|were)\b/i.test(clause) && statePredicate.test(clause);
    const requestedPermission = /^(?:does|do|can|will)\b/i.test(clause) && permissionPredicate.test(clause);
    const requestedOutcome = /^(?:has|have|did|was|were|will)\b/i.test(clause) && outcomePredicate.test(clause);
    if ((asset || actualCue.test(clause)) && (requestedState || requestedPermission || requestedOutcome)) return reason;
    if (stateQuery.test(clause) && (asset || actualCue.test(clause))) return reason;
  }
  return null;
}

// This is bounded lexical request syntax, not a general intent/negation parser.
// Source-only definitions, examples, conditions and procedural “how/which”
// questions remain subject to ordinary selection/grounding. Unrecognized live
// requests can still reach the selector; this gate is not universal calibration.
// Neither question text nor public documentation supplies verified cloud state.
