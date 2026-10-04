import { isDeepStrictEqual } from 'node:util';

export const ANSWER_CONTEXT_PROTOCOL = 'document-scoped-context-1.0.0';
const CAPS = Object.freeze({ documents: 2, pointsPerDocument: 3, newPoints: 4 });
const escapePattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

function awsTitleAlias(heading) {
  // Remove provider framing from a real indexed title, not topic-specific facts.
  let alias = words(heading).replace(/\b(?:amazon|aws) s3\b/g, '').replace(/\bs3\b/g, '').trim();
  const framing = /^(?:a|an|the|in|of|for|with|and)\s+|\s+(?:a|an|the|in|of|for|with|and)$/g;
  let previous;
  do { previous = alias; alias = alias.replace(framing, '').trim(); } while (alias !== previous);
  return alias.replace(/\s+/g, ' ');
}

function requestedDocuments(question, ctx) {
  const wantsAws = /\b(?:aws|amazon)\b/i.test(question);
  const requests = [];
  for (const document of ctx.baseline.manifest.documents) {
    const roots = [...new Set(ctx.chunks.filter((chunk) => chunk.documentId === document.documentId).map((chunk) => chunk.headingPath[0]))];
    if (document.sourceType === 'terraform') {
      const names = roots.flatMap((heading) => heading.match(/^Resource:\s*([A-Za-z_]\w*)\s*$/)?.[1] ?? []);
      for (const alias of names) {
        // Identifier boundaries prevent the bucket resource from matching a
        // dedicated resource with the same prefix, including inside backticks.
        const match = new RegExp(`(?<![A-Za-z0-9_])${escapePattern(alias)}(?![A-Za-z0-9_])`, 'i').exec(question);
        if (match) { requests.push({ documentId: document.documentId, sourceType: document.sourceType, alias, reason: 'explicit-resource-name', position: match.index }); break; }
      }
    } else if (document.sourceType === 'aws' && wantsAws) {
      const aliases = [...new Set([words(document.documentId.replace(/^aws-s3-/, '')), ...roots.map(words), ...roots.map(awsTitleAlias)])].filter((alias) => alias.split(' ').length >= 2);
      const matches = aliases.flatMap((alias) => {
        const pattern = alias.split(' ').map(escapePattern).join('[^A-Za-z0-9]+');
        const match = new RegExp(`(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`, 'i').exec(question);
        return match ? [{ alias, position: match.index }] : [];
      }).sort((left, right) => left.position - right.position || right.alias.length - left.alias.length);
      if (matches.length) requests.push({ documentId: document.documentId, sourceType: document.sourceType, ...matches[0], reason: 'explicit-aws-document-topic' });
    }
  }
  return requests.sort((left, right) => left.position - right.position || left.documentId.localeCompare(right.documentId)).map(({ position, ...request }, index) => ({ ...request, selected: index < CAPS.documents }));
}

function validatePoint(point, catalog) {
  if (!point || !catalog.has(point.id) || !isDeepStrictEqual(point.payload, catalog.get(point.id))) throw new Error('Answer context point does not match the validated ready corpus.');
  if (!Number.isFinite(point.score)) throw new Error('Answer context point has an invalid retrieval score.');
}

/** Answer-only routing. Raw search results and benchmark ranking stay intact. */
export async function retrieveAnswerContext({ question, vector, rawPoints, ctx, signal }) {
  signal?.throwIfAborted();
  const catalog = new Map(ctx.chunks.map((chunk) => [chunk.pointId, chunk]));
  const raw = new Map();
  for (const point of rawPoints) { validatePoint(point, catalog); if (!raw.has(point.id)) raw.set(point.id, point); }
  const requested = requestedDocuments(question, ctx);
  const selected = requested.filter((request) => request.selected);
  const additions = new Map();
  const queries = [];
  const omitted = [];
  const priority = [];
  for (const request of selected) {
    signal?.throwIfAborted();
    const fetched = await ctx.store.queryDocument(vector, ctx.expected.embeddingConfigId, request.documentId, CAPS.pointsPerDocument, { signal });
    signal?.throwIfAborted();
    if (!Array.isArray(fetched) || fetched.length > CAPS.pointsPerDocument) throw new Error('Answer context query exceeded its point limit.');
    for (const point of fetched) {
      validatePoint(point, catalog);
      if (point.payload.documentId !== request.documentId) throw new Error('Answer context query returned a different document.');
    }
    queries.push({ documentId: request.documentId, alias: request.alias, reason: request.reason, rankings: fetched.map((point) => ({ pointId: point.id, score: point.score, evidenceId: point.payload.evidenceId })) });
    for (const point of fetched) {
      if (raw.has(point.id) || additions.has(point.id)) priority.push(point.id);
      else if (additions.size < CAPS.newPoints) { additions.set(point.id, point); priority.push(point.id); }
      else omitted.push({ pointId: point.id, documentId: request.documentId, reason: 'supplement-point-cap' });
    }
    // An explicit document stays ahead of unrelated raw candidates even if an
    // original point from it did not appear in the bounded supplemental query.
    for (const point of raw.values()) if (point.payload.documentId === request.documentId) priority.push(point.id);
  }
  const ids = [...new Set([...priority, ...raw.keys(), ...additions.keys()])];
  const points = ids.map((id) => raw.get(id) ?? additions.get(id));
  signal?.throwIfAborted();
  return {
    points,
    diagnostics: {
      protocol: ANSWER_CONTEXT_PROTOCOL,
      caps: { ...CAPS },
      requestedDocuments: requested,
      queries,
      addedPointIds: [...additions.keys()],
      omittedSupplementPointIds: omitted.map((point) => point.pointId),
      omittedSupplements: omitted,
      sourceOrigins: points.map((point) => {
        const request = selected.find((entry) => entry.documentId === point.payload.documentId);
        return { pointId: point.id, origin: raw.has(point.id) ? 'raw' : 'supplement', documentId: point.payload.documentId, reason: request?.reason ?? 'raw-top-k', ...(request ? { alias: request.alias } : {}) };
      }),
    },
  };
}
