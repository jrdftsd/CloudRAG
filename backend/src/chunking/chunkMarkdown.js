import { evidenceSections, markdownBlocks } from './markdown.js';
import { hash, chunkIdentity, profileFingerprint } from './identity.js';

export const CHUNKER_VERSION = '1.0.0';
export class ChunkingError extends Error {
  constructor(code, documentId, evidenceId, message) {
    super(`${documentId}/${evidenceId}: ${message}`);
    this.name = 'ChunkingError';
    this.code = code;
    this.documentId = documentId;
    this.evidenceId = evidenceId;
  }
}

export function chunkEvidence({ markdown, document, evidence, embeddingConfig, countTokens, preferredTokens = 512 }) {
  const fail = (code, message) => { throw new ChunkingError(code, document.documentId, evidence.evidenceId, message); };
  if (evidence.documentId !== document.documentId) fail('DOCUMENT_MISMATCH', 'evidence belongs to another document');
  if (hash(Buffer.from(markdown, 'utf8')) !== document.contentHash) fail('DOCUMENT_HASH_MISMATCH', 'source bytes differ from the pinned document');
  if (embeddingConfig.chunkerVersion !== CHUNKER_VERSION) fail('CHUNKER_VERSION_MISMATCH', 'profile does not match the chunker');
  if (embeddingConfig.truncate !== false) fail('TRUNCATION_ENABLED', 'truncate must be false');
  const maximum = embeddingConfig.maxInputTokens;
  if (!Number.isSafeInteger(maximum) || maximum < 1 || !Number.isSafeInteger(preferredTokens) || preferredTokens < 1 || preferredTokens > maximum) fail('INVALID_TOKEN_LIMIT', 'require 0 < preferredTokens <= maxInputTokens');
  if (typeof countTokens !== 'function') fail('TOKENIZER_REQUIRED', 'a model-compatible token counter is required');
  const embeddingConfigId = profileFingerprint(embeddingConfig);
  const chunks = [];
  let sections;
  try { sections = evidenceSections(markdown, evidence); }
  catch (error) { fail('INVALID_MARKDOWN', error.message); }
  for (const section of sections) {
    const headings = section.headingPath.map((title, index) => `${'#'.repeat(section.headingLevels[index])} ${title}`).join('\n');
    const render = (body) => `${headings}\n\n${body}`;
    const tokens = (body) => {
      const count = countTokens(embeddingConfig.documentPrefix + render(body));
      if (!Number.isSafeInteger(count) || count < 1) fail('INVALID_TOKEN_COUNT', 'tokenizer returned an invalid count');
      return count;
    };
    if (tokens('') >= maximum) fail('HEADING_TOO_LARGE', 'heading context and task prefix leave no room for content');
    const output = (body) => {
      if (!body.trim()) return;
      const content = render(body);
      if (tokens(body) > maximum) fail('CHUNK_TOO_LARGE', 'chunk exceeds the complete input-token limit');
      const contentHash = hash(content);
      const chunkIndex = chunks.length;
      chunks.push({
        pointId: chunkIdentity(document.documentId, evidence.evidenceId, chunkIndex, contentHash),
        evidenceId: evidence.evidenceId, documentId: document.documentId,
        headingPath: section.headingPath, chunkIndex, sourceType: document.sourceType,
        canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision,
        chunkerVersion: CHUNKER_VERSION, content, contentHash,
        documentContentHash: document.contentHash, embeddingConfigId,
      });
    };
    // Split oversized prose by sentence, then whitespace; never decode token IDs
    // back into text (that would change source casing, accents, and punctuation).
    const splitProse = (text) => {
      if (tokens(text) <= preferredTokens) return [text];
      const sentences = Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text), ({ segment }) => segment);
      const pieces = [];
      let current = '';
      for (const sentence of sentences) {
        const clean = sentence.trim();
        if (!clean) continue;
        const units = tokens(clean) <= preferredTokens ? [clean] : (clean.match(/\S+/gu) ?? []);
        for (const unit of units) {
          if (tokens(unit) > maximum) fail('PROSE_TOKEN_TOO_LARGE', 'an indivisible prose unit exceeds the model limit');
          const candidate = current ? `${current} ${unit}` : unit;
          if (current && tokens(candidate) > preferredTokens) { pieces.push(current); current = unit; }
          else current = candidate;
        }
      }
      if (current) pieces.push(current);
      return pieces;
    };
    let blocks;
    try { blocks = markdownBlocks(section.content); }
    catch (error) { fail('INVALID_MARKDOWN', error.message); }
    let pending = '';
    for (const block of blocks) {
      if (block.kind === 'code' && tokens(block.text) > maximum) fail('CODE_BLOCK_TOO_LARGE', 'fenced code exceeds the model limit; no automatic code splitting');
      const pieces = block.kind === 'code' ? [block.text] : splitProse(block.text);
      for (const piece of pieces) {
        const candidate = pending ? `${pending}\n\n${piece}` : piece;
        if (pending && tokens(candidate) > preferredTokens) { output(pending); pending = ''; }
        if (tokens(piece) > preferredTokens) {
          output(piece); // An intact code block can exceed the preferred size.
        } else {
          pending = pending ? `${pending}\n\n${piece}` : piece;
        }
      }
    }
    output(pending);
  }
  if (!chunks.length) fail('EMPTY_EVIDENCE', 'no nonempty chunks were produced');
  return chunks;
}
