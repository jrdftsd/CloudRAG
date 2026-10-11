const maskQuoted = text => text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, quote => ' '.repeat(quote.length));
const identifier = '[A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)*';
const field = `(?:\`${identifier}\`|${identifier})`;
const list = `${field}(?:\\s*(?:,\\s*(?:(?:and|or)\\s+)?|(?:and|or)\\s+)${field}){0,5}`;

// Explicit catalog syntax only: a positive request head, at most six names,
// and a complete catalog boundary. Ordinary noun phrases/quoted requests do
// not expand coverage. Unknown names stay visible as missing requests.
export function fieldCatalogRequests(question) {
  const text = maskQuoted(question);
  const pattern = new RegExp(`(?:^|[;.!?\\n,:]|\\b(?:also|then|and))\\s*(?:please\\s+)?(?:explain|describe|define|compare|list|state|clarify)\\s+(?:the\\s+)?(${list})\\s+as\\s+(?:(?:a|the)\\s+)?(?:field|argument|parameter)\\s+catalog(?=\\s*(?:$|[?.;:,!)]|(?:for|in)\\b))`, 'gi');
  return [...text.matchAll(pattern)].map(match => ({
    names: match[1].split(/\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)\s*/i).map(name => name.replace(/`/g, '').split('.').at(-1).toLowerCase()),
    // Only an explicitly written Terraform alias can disambiguate ownership.
    // No resource identity or field definition is inferred from an ordinary noun.
    owner: (text.slice(match.index + match[0].length).match(/^\s+for\s+(?:terraform\s+)?(aws_s3_[a-z_]+)\b/i)?.[1]
      ?? [...text.slice(0, match.index + match[0].length).matchAll(/\baws_s3_[a-z_]+\b/gi)].at(-1)?.[0])?.toLowerCase(),
  }));
}

export function requestedFieldCatalogCoverage(question, sources, choices) {
  const sourceMap = new Map(sources.map(source => [source.sourceId, source]));
  const required = [], unresolved = [];
  for (const request of fieldCatalogRequests(question)) for (const name of new Set(request.names)) {
    const matches = choices.filter(choice => {
      const source = sourceMap.get(choice.sourceId);
      return source?.sourceType === 'terraform' && choice.kind === 'prose'
        && choice.text.match(/^[*+-]\s+`([A-Za-z_]\w*)`\s*-/)?.[1].toLowerCase() === name
        && (!request.owner || source.headingPath?.[0]?.toLowerCase() === `resource: ${request.owner}`);
    });
    // Identical duplicate points in one owner/section are one atom. Equal names
    // in different owners/sections remain ambiguous, even with identical text.
    const unique = [...new Map(matches.map(choice => {
      const source = sourceMap.get(choice.sourceId);
      return [JSON.stringify([source.documentId, source.headingPath, choice.text]), choice];
    })).values()];
    if (unique.length === 1) required.push(unique[0]);
    else unresolved.push({ field: name, ...(request.owner ? { resource: request.owner } : {}), reason: unique.length ? 'ambiguous-catalog-field' : 'missing-catalog-field' });
  }
  return { required: [...new Map(required.map(choice => [choice.selectionId, choice])).values()], unresolved };
}
