import { markdownBlocks } from '../chunking/markdown.js';
import { requestedBareFields } from './compact.js';
import { fieldCatalogRequests } from './fieldCatalogCoverage.js';

const argumentName = (block) => block.kind === 'prose' ? block.text.match(/^[*+-]\s+`([A-Za-z_]\w*)`\s*-/)?.[1] : undefined;
const escapePattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const requestHead = /\b(?:explain|describe|define|compare|list|state|clarify|show|copy|reproduce|give|provide|include|add|tell\s+me)\b/gi;
const fieldLead = /^(?:explain|describe|define|compare|list|state|clarify)\s+(?:the\s+)?(?:(?:fields?|arguments?|parameters?)\s*:?\s*|(?:requiredness|optionality|valid\s+values?|meanings?|definitions?|constraints?)\s+(?:of|for)\s+(?:the\s+)?)?$|^(?:state|show|tell\s+me)\s+(?:whether|what)\s+$/i;
const continuation = /^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or|versus|vs\.?)\s+)$/i;
const maskQuoted = (question) => question.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, (quote) => ' '.repeat(quote.length)).replace(/^\s*>.*$/gm, (quote) => ' '.repeat(quote.length));

function positiveRequests(question, chunks) {
  // Quoted prose is data. Backticks remain identifier markup; do not mask them.
  let text = maskQuoted(question);
  const aliases = new Set(chunks.flatMap((chunk) => [chunk.headingPath[0]?.match(/^Resource:\s*([A-Za-z_]\w*)\s*$/)?.[1], ...chunk.headingPath.flatMap((heading) => heading.match(/^`([A-Za-z_]\w*)` Block$/)?.[1] ?? [])]).filter(Boolean));
  // Removing only real indexed scope names keeps coordinated field lists
  // contiguous, e.g. "compare a in resource_one, and b in resource_two".
  for (const alias of aliases) text = text.replace(new RegExp('\\b(?:in|for|from)\\s+(?:Terraform\\s+)?(?:the\\s+)?`?' + escapePattern(alias) + '`?(?![A-Za-z0-9_])', 'gi'), (scope) => ' '.repeat(scope.length));
  const requests = [];
  for (const clause of text.split(/[;!?\n]|\.(?=\s|$)/)) {
    const heads = [...clause.matchAll(requestHead)];
    let excluded = false;
    for (let index = 0; index < heads.length; index++) {
      const head = heads[index];
      const before = clause.slice(index ? heads[index - 1].index + heads[index - 1][0].length : 0, head.index);
      const independent = /\b(?:but|then|separately|instead)\s*,?\s*$/i.test(before);
      excluded = !independent && (excluded || /\b(?:not|never|without|no|omit|exclude|avoid|instead of|rather than)\b/i.test(before));
      if (excluded || /\b(?:notes?|report|sentence|wording|text)\s+(?:says?|mentions?|contains?|reads?|requests?)\b/i.test(before)) continue;
      const segment = clause.slice(head.index, heads[index + 1]?.index ?? clause.length).trim();
      requests.push(segment);
    }
  }
  return requests;
}

function scopedRequests(question, chunks, documents) {
  const original = positiveRequests(question, []), masked = positiveRequests(question, chunks), clean = maskQuoted(question);
  const pattern = (document) => new RegExp('(?<![A-Za-z0-9_])' + escapePattern(document.alias) + '(?![A-Za-z0-9_])', 'gi');
  let offset = 0;
  return original.map((segment, index) => {
    const start = clean.indexOf(segment, offset);
    if (start >= 0) offset = start + segment.length;
    let owners = documents.filter((document) => pattern(document).test(segment));
    if (!owners.length) {
      const preceding = documents.flatMap((document) => [...clean.slice(0, Math.max(0, start)).matchAll(pattern(document))].map((match) => ({ document, position: match.index })));
      preceding.sort((left, right) => right.position - left.position);
      owners = preceding.length ? [preceding[0].document] : [];
    }
    return { text: masked[index] ?? segment, original: segment, documentIds: owners.map((owner) => owner.documentId) };
  });
}

function catalog(chunks) {
  const fields = [], examples = [];
  const groups = new Map();
  for (const chunk of chunks) {
    const key = JSON.stringify([chunk.documentId, chunk.evidenceId, chunk.headingPath]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(chunk);
  }
  for (const group of groups.values()) {
    const blocks = group.sort((left, right) => left.chunkIndex - right.chunkIndex).flatMap((chunk) => markdownBlocks(chunk.content).filter((block) => !/^\s*(?:#{1,6}\s|<a\s)/.test(block.text)).map((block) => ({ ...block, chunk })));
    for (let index = 0; index < blocks.length; index++) {
      const block = blocks[index], name = argumentName(block), next = blocks[index + 1];
      if (name && block.chunk.sourceType === 'terraform') {
        // A following orphan prose fragment can be a split argument atom.
        // Never reconstruct it or label its first fragment complete.
        const complete = block.text.length <= 3800 && !(next?.chunk.pointId !== block.chunk.pointId && next?.kind === 'prose' && !argumentName(next));
        fields.push({ kind: 'field', name, blocks: block.chunk.headingPath.slice(1).flatMap((heading) => heading.match(/^`(\w+)` Block$/)?.[1].toLowerCase() ?? []), pointId: block.chunk.pointId, documentId: block.chunk.documentId, complete, deprecated: block.text.includes('Deprecated') });
      }
      if (block.kind === 'code') {
        const name = block.chunk.headingPath.at(-1);
        examples.push({ kind: 'example', name, pointId: block.chunk.pointId, documentId: block.chunk.documentId, complete: block.text.length <= 3800, text: block.text });
      }
    }
  }
  return { fields, examples };
}

// Fetch what the definition-list grammar will later reserve, so a recognized
// request isn't declined only because its passage was never retrieved.
function definitionListFields(question, fields, requestedDocuments) {
  return fieldCatalogRequests(question).filter((request) => request.owner && !request.unresolvedOwner).flatMap((request) => {
    const owners = requestedDocuments.filter((document) => document.alias.toLowerCase() === request.owner).map((document) => document.documentId);
    return fields.filter((field) => owners.includes(field.documentId) && request.names.includes(field.name.toLowerCase())
      && (!request.block || field.blocks.includes(request.block)));
  });
}

/** Targets are metadata-derived requests, never gold facts or generated text. */
export function requestedContextAtoms(question, chunks, requestedDocuments) {
  const scoped = chunks.filter((chunk) => requestedDocuments.some((request) => request.documentId === chunk.documentId));
  const entries = catalog(scoped), segments = scopedRequests(question, scoped, requestedDocuments);
  const names = new Map(entries.fields.map((field) => [field.name, field]));
  const requestedFields = new Map(requestedDocuments.map((document) => [document.documentId, new Set()]));
  for (const request of segments) {
    const segment = request.text, fields = new Set(requestedBareFields(segment, names));
    const references = [...segment.matchAll(/`([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)`|(?<![A-Za-z0-9_`])([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)(?![A-Za-z0-9_`])/g)].flatMap((match) => {
      const written = match[1] ?? match[2], name = [...names.keys()].find((entry) => entry.toLowerCase() === written.split('.').at(-1).toLowerCase());
      return name ? [{ name, start: match.index, end: match.index + match[0].length, explicit: Boolean(match[1]) || /[_.]/.test(written) }] : [];
    });
    let previous;
    const accepted = [];
    for (const reference of references) {
      const direct = fieldLead.test(segment.slice(0, reference.start));
      const coordinated = previous && continuation.test(segment.slice(previous.end, reference.start));
      if ((direct || coordinated) && reference.explicit) fields.add(reference.name);
      if ((direct || coordinated) && fields.has(reference.name)) accepted.push(reference);
      previous = direct || coordinated ? reference : undefined;
    }
    const scopes = requestedDocuments.flatMap((document) => [...request.original.matchAll(new RegExp('(?<![A-Za-z0-9_])' + escapePattern(document.alias) + '(?![A-Za-z0-9_])', 'gi'))].map((match) => ({ documentId: document.documentId, start: match.index, end: match.index + match[0].length }))).sort((left, right) => left.start - right.start);
    for (const reference of accepted) {
      const following = scopes.filter((scope) => scope.start >= reference.end);
      let owners = request.documentIds;
      if (following.length) {
        const coordinated = [following[0]];
        for (const next of following.slice(1)) {
          if (!/^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or)\s+)(?:Terraform\s+)?`?$/i.test(request.original.slice(coordinated.at(-1).end, next.start))) break;
          coordinated.push(next);
        }
        owners = coordinated.map((scope) => scope.documentId);
      } else {
        const preceding = scopes.filter((scope) => scope.end <= reference.start);
        if (preceding.length) owners = [preceding.at(-1).documentId];
      }
      for (const documentId of owners) requestedFields.get(documentId).add(reference.name);
    }
  }
  const requestedExamples = entries.examples.filter((example) => segments.some((request) => {
    if (!request.documentIds.includes(example.documentId)) return false;
    const segment = request.text;
    if (words(example.name).split(' ').length < 2) return false;
    const title = example.name.split(/[^A-Za-z0-9]+/).filter(Boolean).map(escapePattern).join('[^A-Za-z0-9]+');
    const match = new RegExp(`(?<![A-Za-z0-9])${title}(?![A-Za-z0-9])`, 'i').exec(segment);
    return match && /^(?:show|copy|reproduce|give|provide|include|add)\s+(?:(?:me|the|an?|entire|complete|original|registered|source)\s+)*$/i.test(segment.slice(0, match.index)) && /\b(?:example|code|fence)\b/i.test(segment);
  }));
  const listed = definitionListFields(question, entries.fields, requestedDocuments);
  const result = [];
  for (const request of requestedDocuments) {
    const genericExample = segments.some((entry) => {
      if (!entry.documentIds.includes(request.documentId)) return false;
      const segment = entry.original;
      const scopedSegment = segment.replace(new RegExp('(?:Terraform\\s+)?`?' + escapePattern(request.alias) + '`?(?![A-Za-z0-9_])', 'gi'), '').replace(/\s+/g, ' ').trim();
      const match = /^(?:show|copy|reproduce|give|provide|include|add)\s+(?:(?:me|the|an?|entire|complete|original|registered|source)\s+)*(?:example|code|fence)\b/i.exec(scopedSegment);
      return match && /\b(?:entire|complete|original|registered|source)\b/i.test(match[0]) && !/^\s+(?:named|called|titled|with)\b/i.test(scopedSegment.slice(match[0].length));
    });
    const documentExamples = entries.examples.filter((entry) => entry.documentId === request.documentId);
    const uniqueExamples = [...new Map(documentExamples.map((entry) => [entry.text, entry])).values()];
    if (genericExample && uniqueExamples.length === 1) requestedExamples.push(...documentExamples);
    else if (genericExample && uniqueExamples.length > 1) result.push({ documentId: request.documentId, kind: 'example', name: 'registered example', pointIds: [], reason: 'ambiguous-registered-example' });
    else if (!requestedExamples.some((entry) => entry.documentId === request.documentId) && segments.some((entry) => entry.documentIds.includes(request.documentId) && /^(?:show|copy|reproduce|give|provide|include|add)\b/i.test(entry.text) && /\b(?:entire|complete|original|registered|source)\b/i.test(entry.text) && /\b(?:example|code|fence)\b/i.test(entry.text))) result.push({ documentId: request.documentId, kind: 'example', name: 'requested registered example', pointIds: [], reason: 'unmatched-indexed-example-request' });
    const selectedFields = [...requestedFields.get(request.documentId)].flatMap((name) => {
      const matches = entries.fields.filter((entry) => entry.documentId === request.documentId && entry.name === name);
      return matches.some((entry) => !entry.deprecated) ? matches.filter((entry) => !entry.deprecated) : matches;
    });
    const selected = [...new Set([...selectedFields, ...listed.filter((entry) => entry.documentId === request.documentId)]), ...requestedExamples.filter((entry) => entry.documentId === request.documentId)];
    for (const entry of selected) {
      if (result.some((item) => item.documentId === entry.documentId && item.kind === entry.kind && item.name === entry.name)) continue;
      const matches = selected.filter((item) => item.documentId === entry.documentId && item.kind === entry.kind && item.name === entry.name);
      result.push({ documentId: entry.documentId, kind: entry.kind, name: entry.name, pointIds: [...new Set(matches.filter((item) => item.complete).map((item) => item.pointId))], ...(matches.every((item) => !item.complete) ? { reason: 'incomplete-or-oversized-indexed-atom' } : {}) });
    }
  }
  return result;
}
