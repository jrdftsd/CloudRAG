# Markdown chunker and offline preview

The chunker reads only registered evidence from the pinned corpus. It performs
no network calls, model inference, embedding generation, or Qdrant writes.

```powershell
npm run validate
npm test
npm run chunks:preview
```

The preview is written to data/generated/chunks-preview.json (ignored by Git).
It contains full Chunk records, provenance, profile fingerprint, heading context,
and a summary. mode=offline-preview and indexable=false are explicit.
All chunks are generated and schema-validated before the previous preview is
replaced; a generation error does not replace the last successful preview.

## Implemented behavior

- Exact evidence selectors; optional inclusive/exclusive text bounds.
- ATX Markdown headings H1-H6, preserving actual depth even if levels are skipped.
- YAML frontmatter excluded; headings inside code ignored.
- Backtick and tilde fences with matching marker and sufficient closing length.
- Heading subtree selection with each child's actual heading context.
- Paragraph/list-item boundaries; oversized prose splits at sentences and words.
- Code blocks kept whole; explicit source/evidence errors on oversize or malformed
  fences. No automatic code splitting.
- Whitespace-only chunks rejected; code indentation and interior bytes preserved
  after the documented LF line-ending normalization.
- SHA-256 content hashes and deterministic UUIDv5 point IDs.
- Full embedding-input token counts: task prefix + heading context + body,
  including tokenizer special tokens. No character-to-token approximation.

This is a focused parser for the current corpus, not a full CommonMark renderer.
Setext headings, blockquote/list-nested fences, and indented code blocks are not
supported as structural code/headings. Review additional corpora and extend
the parser/tests before indexing other Markdown dialects. Long prose may have
whitespace normalized when split; text casing, words, Unicode, and punctuation
are retained. Source files are never rewritten.

## Tokenizer and limits

The Nomic v1.5 WordPiece tokenizer is vendored at immutable revision
e9b6763023c676ca8431644204f50c2b100d9aab. Its exact file hashes are verified
on load. The lightweight @huggingface/tokenizers dependency is pinned to 0.2.0;
the complete revision identity is recorded in config/tokenizer.json.
See [Tokenizer library documentation](https://github.com/huggingface/tokenizers.js)
and the [Nomic model card](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5).

The preferred size is 512 tokens. The now-ready embedding profile caps complete
inputs at 2,048 tokens; that boundary has been verified against the actual local
Ollama runtime. A code block can exceed 512 if the complete input remains under
2,048. These limits include the task prefix, headings, and special tokens.
Individual prose units over the hard limit fail visibly.

The diagnostic preview stays indexable=false even with a ready profile: it is
not an ingestion operation. Actual embedding requests use truncate=false, verify
the model digest before/after each batch, and reject runtime token-count mismatch.
See embeddings.md for local verification evidence.

## Verified results

On the current eight-document, fifteen-evidence baseline:

- Thirty-four automated tests pass, including a standard UUIDv5 reference vector.
- Twenty-four schema-valid chunks are generated.
- The largest complete embedding input is 554 tokens; it is an intact code
  example above the preferred size.
- Corpus tests verify every selected code block appears whole in exactly one
  output chunk, all chunks obey the preview cap, and repeat generation is stable.
- Manually inspected examples cover bucket creation, versioning, lifecycle, and
  bounded AWS public-access guidance.

These are preprocessing results. No retrieval accuracy or latency is reported.
