const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Bounded positive inspection requests. Match whole retrieved AWS prose, never
// synthesize operation names, audiences or policy meanings from the question.
export function requestedProseCoverage(question, sources, choices) {
  const text = question.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, quote => ' '.repeat(quote.length));
  const requests = [...text.matchAll(/(?:^|[;.!?\n]|\b(?:also|then|and))\s*(?:please\s+)?(?:give|provide|include|return|copy|show|describe|explain|define|list)\s+([^;.!?\n]+)/gi)]
    .map(match => match[1]).filter(request => !/\b(?:not|no|without|except|instead of|rather than)\b/i.test(request));
  const awsIds = new Set(sources.filter(source => source.sourceType === 'aws').map(source => source.sourceId));
  const prose = choices.filter(choice => choice.kind === 'prose' && awsIds.has(choice.sourceId));
  const required = [], unresolved = [];
  const reserve = (name, matches) => {
    const unique = [...new Map(matches.map(choice => [choice.text, choice])).values()];
    if (unique.length === 1) required.push(unique[0]);
    else unresolved.push({ request: name, reason: unique.length ? 'ambiguous-complete-prose' : 'missing-complete-prose' });
  };
  if (requests.some(request => /\b(?:complete|entire)\s+api\s+(?:sequence|operations?)\b/i.test(request))) {
    reserve('complete API sequence', prose.filter(choice => /\bAPI operations?\b/i.test(choice.text) && [...choice.text.matchAll(/`[A-Z][A-Za-z0-9]+`/g)].length >= 2));
  }
  if (requests.some(request => /\bACL\s+audiences\b/i.test(request) && /\bread\b/i.test(request) && /\bwrite\b/i.test(request) && /\bfull[ -]access\b/i.test(request))) {
    reserve('read/write/full-access ACL audiences', prose.filter(choice => /\bACLs?\b/i.test(choice.text) && /\bread\b/i.test(choice.text) && /\bwrite\b/i.test(choice.text) && /\bfull[ -]access\b/i.test(choice.text)));
  }
  const properties = new Set(prose.flatMap(choice => [...choice.text.matchAll(/"([A-Za-z_]\w*)"\s*:/g)].map(match => match[1])));
  for (const request of requests) for (const match of request.matchAll(/\b([A-Za-z_]\w*)\s*\/\s*([A-Za-z_]\w*)\b/g)) {
    const names = [match[1], match[2]];
    if (!names.some(name => properties.has(name))) continue;
    reserve('explicit property pair ' + names.join('/'), prose.filter(choice => names.every(name => new RegExp('\\b' + escapePattern(name) + '\\b', 'i').test(choice.text))));
  }
  return { required: [...new Map(required.map(choice => [choice.selectionId, choice])).values()], unresolved };
}
