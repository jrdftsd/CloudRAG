# Document, Evidence, and Chunk contracts

Authoritative machine-readable definitions are in backend/schemas.
data/corpus-manifest.json and data/evidence-registry.json are their initial inputs.

## Document

contentHash is lowercase SHA-256 over **the exact downloaded file bytes**. Do not
normalize line endings in vendored files; .gitattributes disables text conversion
for the corpus. Decode UTF-8 for parsing separately.

Terraform sourceRevision is an immutable 40-character Git commit; sourceVersion
identifies the release tag. AWS sourceRevision is sha256:<contentHash>, with
revisionType=content-snapshot and an actual UTC capturedAt. This is a local
snapshot identity, not a claim that AWS exposes an upstream revision number.
canonicalUrl identifies the human-readable source; downloadUrl identifies the
download representation. Relative AWS Markdown links must be resolved against
the original source URL if displayed later.

## Evidence

evidenceId is a curated semantic label independent of generated chunks.
headingPath contains exact source headings, including the root title; do not
silently normalize or fuzzy-match them. Repeated paths fail validation.

includeDescendants=false selects the heading's direct body up to the next
heading of any depth. true selects its subtree up to the next heading at the
same or shallower depth. Frontmatter and headings inside fenced code do not
create sections.

Optional startText/endText narrow a selected body: start is inclusive and end
is exclusive. Both markers must be unique; the end must follow the start.
AWS public-access guidance uses these bounds because the source represents
individual recommendations as bold text rather than Markdown headings.

Validate that selectors remain nonempty whenever the corpus is updated. Review
semantic relevance as well as mechanical validity. Evidence labels must not
overlap in ways that inflate benchmark scores.

## Chunk (implemented)

Each chunk carries its evidenceId, source provenance, documentContentHash, and
embeddingConfigId. chunkIndex is zero-based **within one evidence label**.
Content excludes frontmatter; retains code fences and heading hierarchy.
Include heading context when composing embedding text. The evidenceId is
metadata, not artificial benchmark text inserted into the embedding input.

contentHash hashes the exact UTF-8 chunk content, before task prefixes. Use
LF in generated chunk content. Empty/whitespace-only chunks are invalid.

Use this fixed project UUIDv5 namespace:
`5a61d818-4a84-4db5-aad9-d3b1ad0f904b`.
The UUID name is UTF-8 JSON.stringify of this ordered array:

```text
[documentId, evidenceId, chunkIndex, contentHash]
```

The seed avoids ambiguous string concatenation. Identical content and identity
produce identical point IDs. Content changes produce new IDs; heading edits
require an evidence-registry review. UUID generation and chunking are implemented
in backend/src/chunking; see chunking.md for preview limitations.

## Size and code policy

Measure tokens with the pinned model-compatible tokenizer, including heading
context and task prefix. A preferred chunk size is not the model input limit.
Prose may split at sensible boundaries. A fenced block must remain intact if
it fits the model limit, even when larger than the preferred chunk size.
An over-limit block fails ingestion with documentId/evidenceId details.
No automatic code splitting in v1. Always request truncate=false.

## Serialized re-ingestion (implemented)

Parse the entire document; generate every chunk and every embedding before
mutating its points. Verify dimensions and finite numeric vectors. Upsert with
completion acknowledged; only then delete old point IDs not in the new set,
filtered to this document and collection. Mark success after cleanup completes.

If embedding fails, make no mutations. If upsert partially fails, skip cleanup
and record failure; retry may leave mixed revisions temporarily. Cleanup failure
also prevents a success result. Queries during document updates are not atomic;
the MVP serializes ingestion and can pause evaluation until it completes.
Deleting a document from the manifest needs a separate explicit removal step.
Later, a completely rebuilt collection and alias swap can provide atomic updates.

CLI ingestion, search, evaluation, and live verification share an exclusive local
collection-operation lock. The durable profile is marked ingesting before point
mutations, ready only after all documents finish, and failed on error. Queries
validate source manifests, collection geometry, expected point IDs/payloads,
profile fingerprint, and corpus identity. Removing a document from the manifest
does not automatically authorize deleting it; unexpected document points block
readiness until explicitly resolved. See qdrant.md for storage and recovery.
