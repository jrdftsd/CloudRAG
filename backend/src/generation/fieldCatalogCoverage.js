const maskQuoted = text => text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, quote => ' '.repeat(quote.length));
const identifier = '[A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)*';
const field = `(?:\`${identifier}\`|${identifier})`;
const list = `${field}(?:\\s*(?:,\\s*(?:(?:and|or)\\s+)?|(?:and|or)\\s+)${field}){0,5}`;
const resource = '`?(aws_s3_[a-z_]+)`?';
const boundary = '(?=\\s*(?:$|[?.;:,!)]|(?:for|in|of)\\b))';
const forms = [
  new RegExp(`^(?:the\\s+)?(${list})\\s+as\\s+(?:(?:a|an|the)\\s+)?(?:field|argument|parameter)\\s+catalog${boundary}`, 'i'),
  new RegExp(`^(?:the\\s+)?(${field})\\s+block\\s+(?:fields|arguments|parameters)\\s+(${list})${boundary}`, 'i'),
  new RegExp(`^(?:the\\s+)?(?:complete|entire)\\s+(${list})\\s+(?:(?:field|argument|parameter)\\s+)?definitions?${boundary}`, 'i'),
  new RegExp(`^(?:the\\s+)?(${list})\\s+in\\s+its\\s+(${field})\\s+block${boundary}`, 'i'),
];
const clean = name => name.replace(/`/g, '').toLowerCase();

// Selection-only grammar. Each request keeps its own ownership; only an
// explicit "its ... block" may refer to a preceding unambiguous request.
export function fieldCatalogRequests(question) {
  const text = maskQuoted(question), requests = [];
  const heads = /(?:^|[;!?\n,:]|\.(?!\w)|\b(?:also|then|and|separately))\s*(?:please\s+)?(?:explain|describe|define|compare|list|state|clarify)\s+/gi;
  let antecedent;
  const parse = (start, headStart, continuation = false) => {
    const tail = text.slice(start);
    const index = continuation ? 2 : forms.findIndex(form => form.test(tail));
    const match = forms[index]?.exec(tail);
    if (!match) return;
    const block = index === 1 ? clean(match[1]) : index === 3 ? clean(match[2]) : undefined;
    const written = (index === 1 ? match[2] : match[1]).split(/\s*(?:,\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)\s*/i).map(clean);
    const end = start + match[0].length;
    if (index === 1 && /^\s*,/.test(text.slice(end))) return;
    const suffix = text.slice(end);
    const local = suffix.match(new RegExp(`^\\s+(?:for|in|of)\\s+(?:Terraform\\s+)?${resource}(?![\\w\`])`, 'i'));
    const prefix = text.slice(0, headStart).match(new RegExp(`(?:^|[.!?;\\n])\\s*(?:From|For|In)\\s+(?:Terraform\\s+)?${resource}\\s*[,]?\\s*$`, 'i'));
    const explicit = local?.[1] ?? prefix?.[1];
    const conflicting = local && new RegExp(`^\\s+(?:and|or)\\s+(?:Terraform\\s+)?${resource}(?![\\w\`])`, 'i').test(suffix.slice(local[0].length));
    const owner = explicit?.toLowerCase() ?? (index === 3 ? antecedent : undefined);
    const unresolvedOwner = Boolean(conflicting || (index === 3 && !owner) || ((index === 1 || index === 2) && !owner));
    requests.push({ names: written.map(name => name.split('.').at(-1)), paths: written, owner, ...(block ? { block } : {}), ...(unresolvedOwner ? { unresolvedOwner: true } : {}) });
    if (explicit || conflicting) antecedent = conflicting ? undefined : owner;
    if (index === 2 && local) {
      const next = end + local[0].length;
      const join = text.slice(next).match(/^\s+and\s+(?=(?:the\s+)?(?:complete|entire)\b)/i);
      if (join) parse(next + join[0].length, next, true);
    }
  };
  for (const head of text.matchAll(heads)) parse(head.index + head[0].length, head.index);
  return requests;
}

export function requestedFieldCatalogCoverage(question, sources, choices) {
  const requests = fieldCatalogRequests(question);
  const sourceMap = new Map(sources.map(source => [source.sourceId, source]));
  const required = [], unresolved = [];
  for (const request of requests) for (const [index, name] of request.names.entries()) {
    const path = request.paths[index].split('.');
    const pathOwner = path.find(part => /^aws_s3_/.test(part));
    const knownBlocks = new Set(sources.flatMap(source => (source.headingPath ?? []).flatMap(heading => heading.match(/^`?([A-Za-z_]\w*)`?\s+Block$/i)?.[1]?.toLowerCase() ?? [])));
    const blocks = path.slice(pathOwner ? path.indexOf(pathOwner) + 1 : 0, -1).filter(block => knownBlocks.has(block));
    if (request.block) blocks.push(request.block);
    const matches = choices.filter(choice => {
      const source = sourceMap.get(choice.sourceId);
      const headings = source?.headingPath ?? [];
      const actualBlocks = headings.slice(1).flatMap(heading => heading.match(/^`?([A-Za-z_]\w*)`?\s+Block$/i)?.[1]?.toLowerCase() ?? []);
      return !request.unresolvedOwner && !(pathOwner && request.owner && pathOwner !== request.owner)
        && source?.sourceType === 'terraform' && headings.includes('Argument Reference') && choice.kind === 'prose'
        && choice.text.match(/^[*+-]\s+`([A-Za-z_]\w*)`\s*-/)?.[1].toLowerCase() === name
        && (!(request.owner ?? pathOwner) || headings[0]?.toLowerCase() === `resource: ${request.owner ?? pathOwner}`)
        && blocks.every(block => actualBlocks.includes(block));
    });
    // Identical duplicate points within an owner/section are one complete atom.
    const unique = [...new Map(matches.map(choice => {
      const source = sourceMap.get(choice.sourceId);
      return [JSON.stringify([source.documentId, source.headingPath, choice.text]), choice];
    })).values()];
    if (unique.length === 1) required.push(unique[0]);
    else unresolved.push({ field: name, ...(request.owner ? { resource: request.owner } : {}), ...(request.block ? { block: request.block } : {}), reason: unique.length ? 'ambiguous-catalog-field' : 'missing-catalog-field' });
  }
  return { requests, required: [...new Map(required.map(choice => [choice.selectionId, choice])).values()], unresolved };
}
