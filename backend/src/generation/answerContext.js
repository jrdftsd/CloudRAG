import { isDeepStrictEqual } from 'node:util';
import { requestedContextAtoms } from './answerContextTargets.js';
import { describesOldVersionCleanup } from './scopeRequest.js';

export const ANSWER_CONTEXT_PROTOCOL = 'document-scoped-context-1.7.0';
// People rarely name the resource that removes old versions, and similarity
// search can miss it. A question that names any Terraform resource is left alone.
const OLD_VERSION_RESOURCE = 'aws_s3_bucket_lifecycle_configuration';
// In that document the passage on unfinished uploads can outrank the example for
// old versions, so it isn't added unless the question mentions uploads.
const UPLOAD_PASSAGE = /\babort_incomplete_multipart_upload\b/;
// Search ranks Terraform passages above the AWS guide that names these services
// or explains which version a read returns, so such questions fetch the guide too.
const AWS_SERVICES = [
  ['AWS Config', /\baws\s+config(?:\s+rules?)?\b(?!\s+files?\b)/i],
  ['AWS Trusted Advisor', /\btrusted\s+advisor\b/i],
  ['AWS CloudTrail', /\bcloudtrail\b/i],
  ['AWS Organizations', /\baws\s+organizations\b/i],
];
const VERSION_READ_GUIDE = 'Data protection in Amazon S3';
const READS = String.raw`(?:get(?:s|ting)?(?!\s+rid\b)|reads?|fetch\w*|download\w*|retriev\w*|request\w*|return\w*|serve[sd]?|receiv\w*)`;
const VERSION_READ = new RegExp(`\\b(?:which|what)\\s+version\\b[^.;!?\\n]*\\b${READS}\\b|\\b${READS}\\b(?:\\s+\\w+){0,4}\\s+(?:old|older|previous|prior|earlier|specific)\\s+(?:(?:object|file)\\s+)?versions?\\b`, 'i');
const SOFTWARE_VERSION = /\bversions?\s+of\s+(?:the\s+)?(?:aws|terraform|provider|sdk|cli)\b|\b(?:provider|terraform|cli|sdk)\s+versions?\b/i;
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

// "Public access block" for aws_s3_bucket_public_access_block. One-word names,
// such as versioning, are too common to count.
function plainNamePattern(resource) {
  const parts = resource.replace(/^aws_s3_bucket_?/, '').split('_').filter(Boolean);
  return parts.length < 2 ? null : new RegExp(`(?<![A-Za-z0-9_])${parts.map(escapePattern).join('[\\s-]+')}s?(?![A-Za-z0-9_])`, 'i');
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
  if (describesOldVersionCleanup(question) && !requests.some((request) => request.sourceType === 'terraform')) {
    const chunk = ctx.chunks.find((entry) => entry.headingPath[0] === `Resource: ${OLD_VERSION_RESOURCE}`);
    if (chunk) requests.push({ documentId: chunk.documentId, sourceType: chunk.sourceType, alias: OLD_VERSION_RESOURCE, reason: 'described-old-version-cleanup', position: question.length });
  }
  const text = question.replace(/"[^"\n]*"|“[^”\n]*”/g, ' '); // Quoted wording isn't a request.
  // Added guides come after the lifecycle document, so they never take its place.
  const addGuide = (chunk, reason) => {
    if (chunk && !requests.some((request) => request.documentId === chunk.documentId)) requests.push({ documentId: chunk.documentId, sourceType: chunk.sourceType, alias: chunk.headingPath[0], reason, position: question.length + 1 });
  };
  const guides = ctx.chunks.filter((chunk) => chunk.sourceType === 'aws');
  for (const [name, pattern] of AWS_SERVICES) if (pattern.test(text)) addGuide(guides.find((chunk) => chunk.content.includes(name)), 'named-aws-service');
  if (VERSION_READ.test(text) && !SOFTWARE_VERSION.test(text) && !describesOldVersionCleanup(question)) addGuide(guides.find((chunk) => chunk.headingPath[0] === VERSION_READ_GUIDE), 'described-version-read');
  // Resources named in plain words come last, so they never take another document's place.
  for (const chunk of ctx.chunks.filter((entry) => entry.sourceType === 'terraform')) {
    const resource = chunk.headingPath[0].match(/^Resource:\s*([A-Za-z_]\w*)\s*$/)?.[1];
    if (!resource || requests.some((request) => request.documentId === chunk.documentId) || !plainNamePattern(resource)?.test(text)) continue;
    requests.push({ documentId: chunk.documentId, sourceType: chunk.sourceType, alias: resource, reason: 'described-resource-name', position: question.length + 2 });
  }
  return requests.sort((left, right) => left.position - right.position || left.documentId.localeCompare(right.documentId)).map(({ position, ...request }, index) => ({ ...request, selected: index < CAPS.documents }));
}

function validatePoint(point, catalog) {
  if (!point || !catalog.has(point.id) || !isDeepStrictEqual(point.payload, catalog.get(point.id))) throw new Error('Answer context point does not match the validated ready corpus.');
  if (!Number.isFinite(point.score)) throw new Error('Answer context point has an invalid retrieval score.');
}

/**
 * Answer-only routing. Raw search results and benchmark ranking stay intact.
 * rankedPoints is the whole index by similarity, for a model with room for all of it.
 * Search often ranks the right passage below several alike ones, so the rest is added last,
 * and a full prompt drops the least similar passages first.
 */
export async function retrieveAnswerContext({ question, vector, rawPoints, rankedPoints = [], ctx, signal }) {
  signal?.throwIfAborted();
  if (!Array.isArray(rawPoints) || rawPoints.length > 5) throw new Error('Answer context raw query exceeded its point limit.');
  const catalog = new Map(ctx.chunks.map((chunk) => [chunk.pointId, chunk]));
  const raw = new Map();
  for (const point of rawPoints) { validatePoint(point, catalog); if (!raw.has(point.id)) raw.set(point.id, point); }
  const requested = requestedDocuments(question, ctx);
  const selected = requested.filter((request) => request.selected);
  const additions = new Map();
  const queries = [];
  const targetedQueries = [];
  const offTopic = describesOldVersionCleanup(question) && !/\bupload/i.test(question)
    ? ctx.chunks.filter((chunk) => UPLOAD_PASSAGE.test(chunk.headingPath.at(-1))).map((chunk) => chunk.pointId) : [];
  const omitted = [];
  const priority = [];
  const requestedAtoms = requestedContextAtoms(question, ctx.chunks, requested);
  const usedByDocument = new Map();
  const omit = (pointId, documentId, reason) => {
    if (!omitted.some((entry) => entry.pointId === pointId && entry.reason === reason)) omitted.push({ pointId, documentId, reason });
  };
  // Reserve both caps for requested atoms in all selected documents before any
  // similarity-only addition can consume the remaining global point budget.
  for (const request of requested) {
    const ids = [...new Set(requestedAtoms.filter((atom) => atom.documentId === request.documentId).flatMap((atom) => atom.pointIds))];
    if (!request.selected) { for (const id of ids) if (!raw.has(id)) omit(id, request.documentId, 'document-cap'); continue; }
    const pointIds = [];
    for (const id of ids) {
      if (raw.has(id)) { priority.push(id); continue; }
      if (pointIds.length >= CAPS.pointsPerDocument) omit(id, request.documentId, 'document-point-cap');
      else if (additions.size + pointIds.length >= CAPS.newPoints) omit(id, request.documentId, 'supplement-point-cap');
      else pointIds.push(id);
    }
    usedByDocument.set(request.documentId, pointIds.length);
    if (!pointIds.length) continue;
    signal?.throwIfAborted();
    const fetched = await ctx.store.queryDocument(vector, ctx.expected.embeddingConfigId, request.documentId, pointIds.length, { signal, pointIds });
    signal?.throwIfAborted();
    if (!Array.isArray(fetched) || fetched.length !== pointIds.length) throw new Error('Answer context targeted query is missing requested points.');
    const found = new Map();
    for (const point of fetched) {
      validatePoint(point, catalog);
      if (point.payload.documentId !== request.documentId || !pointIds.includes(point.id)) throw new Error('Answer context targeted query returned an unexpected point.');
      if (found.has(point.id)) throw new Error('Answer context targeted query returned duplicate points.');
      found.set(point.id, point);
    }
    if (pointIds.some((id) => !found.has(id))) throw new Error('Answer context targeted query is missing requested points.');
    targetedQueries.push({ documentId: request.documentId, pointIds, rankings: fetched.map((point) => ({ pointId: point.id, score: point.score, evidenceId: point.payload.evidenceId })) });
    for (const id of pointIds) { additions.set(id, found.get(id)); priority.push(id); }
  }
  for (const request of selected) {
    const limit = CAPS.pointsPerDocument - (usedByDocument.get(request.documentId) ?? 0);
    if (!limit) { for (const point of raw.values()) if (point.payload.documentId === request.documentId) priority.push(point.id); continue; }
    signal?.throwIfAborted();
    const fetched = await ctx.store.queryDocument(vector, ctx.expected.embeddingConfigId, request.documentId, limit, { signal, ...(offTopic.length ? { excludedPointIds: offTopic } : {}) });
    signal?.throwIfAborted();
    if (!Array.isArray(fetched) || fetched.length > limit) throw new Error('Answer context query exceeded its point limit.');
    for (const point of fetched) {
      validatePoint(point, catalog);
      if (point.payload.documentId !== request.documentId) throw new Error('Answer context query returned a different document.');
      if (offTopic.includes(point.id)) throw new Error('Answer context query returned an excluded point.');
    }
    queries.push({ documentId: request.documentId, alias: request.alias, reason: request.reason, limit, rankings: fetched.map((point) => ({ pointId: point.id, score: point.score, evidenceId: point.payload.evidenceId })) });
    for (const point of fetched) {
      if (raw.has(point.id) || additions.has(point.id)) priority.push(point.id);
      else if (additions.size < CAPS.newPoints) { additions.set(point.id, point); priority.push(point.id); }
      else omit(point.id, request.documentId, 'supplement-point-cap');
    }
    // An explicit document stays ahead of unrelated raw candidates even if an
    // original point from it did not appear in the bounded supplemental query.
    for (const point of raw.values()) if (point.payload.documentId === request.documentId) priority.push(point.id);
  }
  const rest = new Map();
  for (const point of rankedPoints) {
    validatePoint(point, catalog);
    if (!raw.has(point.id) && !additions.has(point.id) && !offTopic.includes(point.id)) rest.set(point.id, point);
  }
  const ids = [...new Set([...priority, ...raw.keys(), ...additions.keys(), ...rest.keys()])];
  const points = ids.map((id) => raw.get(id) ?? additions.get(id) ?? rest.get(id));
  signal?.throwIfAborted();
  return {
    points,
    diagnostics: {
      protocol: ANSWER_CONTEXT_PROTOCOL,
      caps: { ...CAPS },
      requestedDocuments: requested,
      requestedAtoms: requestedAtoms.map((atom) => ({ ...atom, selectedPointIds: atom.pointIds.filter((id) => raw.has(id) || additions.has(id)), omittedPointIds: atom.pointIds.filter((id) => !raw.has(id) && !additions.has(id)) })),
      targetedQueries,
      queries,
      addedPointIds: [...additions.keys()],
      indexPointIds: [...rest.keys()],
      omittedSupplementPointIds: omitted.map((point) => point.pointId),
      omittedSupplements: omitted,
      sourceOrigins: points.map((point) => {
        if (rest.has(point.id)) return { pointId: point.id, origin: 'index', documentId: point.payload.documentId, reason: 'rest-of-index' };
        const request = selected.find((entry) => entry.documentId === point.payload.documentId);
        const atoms = requestedAtoms.filter((atom) => atom.pointIds.includes(point.id));
        return { pointId: point.id, origin: raw.has(point.id) ? 'raw' : 'supplement', documentId: point.payload.documentId, reason: atoms.length ? 'requested-indexed-atom' : request?.reason ?? 'raw-top-k', ...(request ? { alias: request.alias } : {}), ...(atoms.length ? { targetKinds: [...new Set(atoms.map((atom) => atom.kind))], targetNames: atoms.map((atom) => atom.name) } : {}) };
      }),
    },
  };
}
