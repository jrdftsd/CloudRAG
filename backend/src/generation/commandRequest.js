export const COMMAND_REQUEST_PROTOCOL = 'command-request-1.0.0';

// This is bounded request syntax, not a semantic classifier. An unexcluded
// command/CLI/shell mention remains a conservative request. Only an immediate
// exclusion phrase (or its uninterrupted coordinated list) removes that mention.
const excludedPrefix = /\b(?:not|no|without|instead of|rather than|(?:do not|don't|don’t)\s+(?:want|need|request|ask for|show|give|provide|include)(?:\s+me)?|not\s+(?:asking|looking)\s+for|(?:omit|exclude))\s+(?:(?:an?|any|the)\s+)?$/i;
const listContinuation = /^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or)\s+)(?:(?:an?|any|the)\s+)?$/i;

export function requestedCommandFamilies(question) {
  const requested = new Set();
  // A negative clause never cancels an independent positive clause. Decimal
  // versions may split too; no numeric version recognition is performed here.
  for (const clause of question.split(/[.;!?\n]/)) {
    const mentions = [...clause.matchAll(/\b(?:(aws|terraform)(?:\s+(and|or)\s+(aws|terraform))?\s+)?(?:cli(?:\s+commands?)?|shell(?:\s+commands?)?|commands?)\b/gi)];
    let previous;
    for (const mention of mentions) {
      const before = clause.slice(0, mention.index);
      mention.excluded = excludedPrefix.test(before) || Boolean(previous?.excluded && listContinuation.test(clause.slice(previous.index + previous[0].length, mention.index)));
      previous = mention;
    }
    // Excluded command phrases do not supply a family for a separate generic
    // request. For ambiguous family context require either supported executable;
    // explicit 'AWS and Terraform commands' requires both families.
    let familyContext = clause;
    for (const mention of [...mentions].reverse()) if (mention.excluded) familyContext = familyContext.slice(0, mention.index) + ' '.repeat(mention[0].length) + familyContext.slice(mention.index + mention[0].length);
    const contextualFamilies = [...new Set([...familyContext.matchAll(/\b(aws|terraform)\b/gi)].map((match) => match[1].toLowerCase()))];
    for (const mention of mentions) {
      if (mention.excluded) continue;
      if (mention[2]?.toLowerCase() === 'or') requested.add('either');
      else if (mention[1]) {
        requested.add(mention[1].toLowerCase());
        if (mention[3]) requested.add(mention[3].toLowerCase());
      } else requested.add(contextualFamilies.length === 1 ? contextualFamilies[0] : 'either');
    }
  }
  return [...requested];
}
