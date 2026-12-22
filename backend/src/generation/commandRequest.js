export const COMMAND_REQUEST_PROTOCOL = 'command-request-1.4.0';

// This is bounded request syntax, not a semantic classifier. An unexcluded
// command/CLI/shell mention remains a conservative request. Only an immediate
// exclusion phrase (or its bounded, uninterrupted coordinated noun list) removes
// that mention. Unsupported/ambiguous syntax remains a conservative request.
const excludedLead = String.raw`\b(?:not|no|without|instead of|rather than|(?:do not|don't|don’t)\s+(?:want|need|request|ask for|show|give|provide|supply|include)(?:\s+me)?|not\s+(?:asking|looking)\s+for|(?:omit|exclude))\s+(?:(?:an?|any|the)\s+)?(?:(?:executable|runnable)\s+)?`;
const excludedPrefix = new RegExp(`${excludedLead}$`, 'i');
const listContinuation = /^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or)\s+)(?:(?:an?|any|the)\s+)?$/i;
const coordinatedEnd = /(?:,\s*)?\b(?:and|or)\s+(?:(?:an?|any|the)\s+)?$/i;
const nounItem = /^[a-z0-9][a-z0-9_'’-]*(?:\s+[a-z0-9][a-z0-9_'’-]*){0,7}$/i;
const clauseWord = /\b(?:only|just|but|then|however|instead|rather|is|are|was|were|be|being|has|have|had|can|could|will|would|should|must|do|does|did|want|need|request|ask|show|give|provide|include|run|execute|use|write|return|print|display|generate|describe|explain|know|suggest|says?)\b/i;

function coordinatedExclusion(before) {
  // Extend an exclusion through at most three prior noun items, eight words
  // each. A predicate/request verb or contrast marker ends this small grammar;
  // it cannot carry negation into an independent positive command request.
  for (const lead of before.matchAll(new RegExp(excludedLead, 'gi'))) {
    const tail = before.slice(lead.index + lead[0].length);
    const end = tail.match(coordinatedEnd);
    if (!end) continue;
    const items = tail.slice(0, end.index).trim().split(/\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)\s*/i);
    if (items.length <= 3 && items.every((item) => nounItem.test(item) && !clauseWord.test(item))) return true;
  }
  return false;
}

// "When we use S3 from the command line" says where someone works. It isn't a
// request for a command unless the question also asks how, or to be shown, something.
const placeLead = /\b(?:when|whenever|if|while)\b[^,]*\b(?:from|through|via|on|in|over|using|with)\s+(?:(?:the|an?|our|my)\s+)?$/i;
const asksForSteps = /\b(?:how\s+(?:do|does|can|could|would|should|to)|help\s+(?:me|us)|(?:need|want|trying)\s+to|flags?|syntax|show|give|write|provide|include|(?:which|what|exact)\s+(?:\w+\s+){0,3}commands?(?!\s+line)|what\s+(?:do|should|can|would)\s+(?:i|we|you)\s+(?:type|enter|run|execute))\b|(?:^|[,.;!?\n])\s*(?:please\s+)?(?:enable|disable|turn|switch|set|create|configure|add|remove|delete|restore|list|check|copy|block|encrypt)\b/i;
function namesPlace(mention, before, after) {
  const place = /^commands?$/i.test(mention) ? /^[\s-]+line\b/i.test(after) : /^(?:aws\s+)?(?:cli|shell)$/i.test(mention);
  return place && placeLead.test(before);
}

export function requestedCommandRequirements(question) {
  const requested = new Map(), wantsSteps = asksForSteps.test(question);
  // A negative clause never cancels an independent positive clause. Decimal
  // versions may split too; no numeric version recognition is performed here.
  for (const clause of question.split(/[.;!?\n]/)) {
    const mentions = [...clause.matchAll(/\b(?:(aws|terraform)(?:\s+(and|or)\s+(aws|terraform))?\s+(?:((?!cli\b|shell\b|executable\b|runnable\b)[a-z][a-z0-9_-]*)\s+(?=commands?\b))?)?(?:cli(?:\s+shell)?(?:\s+(?:(?!(?:and|or|but|then|show|give|provide|supply|include|run|execute|use|write|return|print|display|generate)\b)[a-z][a-z0-9_-]*\s+)?commands?)?|shell(?:\s+commands?)?|commands?)\b/gi)];
    let previous;
    for (const mention of mentions) {
      const before = clause.slice(0, mention.index);
      mention.excluded = excludedPrefix.test(before) || coordinatedExclusion(before) || Boolean(previous?.excluded && listContinuation.test(clause.slice(previous.index + previous[0].length, mention.index)));
      mention.place = !wantsSteps && namesPlace(mention[0], before, clause.slice(mention.index + mention[0].length));
      previous = mention;
    }
    // Excluded command phrases do not supply a family for a separate generic
    // request. For ambiguous family context require either supported executable;
    // explicit 'AWS and Terraform commands' requires both families.
    let familyContext = clause;
    for (const mention of [...mentions].reverse()) if (mention.excluded) familyContext = familyContext.slice(0, mention.index) + ' '.repeat(mention[0].length) + familyContext.slice(mention.index + mention[0].length);
    const contextualFamilies = [...new Set([...familyContext.matchAll(/\b(aws|terraform)\b/gi)].map((match) => match[1].toLowerCase()))];
    for (const mention of mentions) {
      if (mention.excluded || mention.place) continue;
      const add = (family, operation) => requested.set(`${family}:${operation ?? ''}`, { family, ...(operation ? { operation } : {}) });
      if (mention[2]?.toLowerCase() === 'or') add('either');
      else if (mention[1]) {
        const operation = mention[4]?.toLowerCase();
        add(mention[1].toLowerCase(), operation);
        if (mention[3]) add(mention[3].toLowerCase(), operation);
      } else add(contextualFamilies.length === 1 ? contextualFamilies[0] : 'either');
    }
  }
  return [...requested.values()];
}

export function requestedCommandFamilies(question) {
  return [...new Set(requestedCommandRequirements(question).map(request => request.family))];
}
