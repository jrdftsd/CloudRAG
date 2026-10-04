# Verified local embeddings

CloudRAG now has a local Ollama embedding provider. It embeds documents and
questions using the same pinned model, with distinct Nomic task prefixes.
No generation provider is implemented. Qdrant ingestion is now implemented; see qdrant.md.

## Verified configuration

| Setting | Value |
| --- | --- |
| Ollama version used | 0.34.4 |
| Model | nomic-embed-text:v1.5 |
| Manifest digest | sha256:0a109f422b47e3a30ba2b10eca18548e944e8a23073ee3f3e947efcf3c45e59f |
| Vector dimensions | 768 |
| Configured input limit | 2,048 tokens, including prefix and special tokens |
| Distance for future Qdrant collection | Cosine |
| Truncation | Disabled |
| Template | Literal prompt; no automatic task-prefix insertion |

The model's stored native context is 2,048, while its parameters advertise
num_ctx=8192. CloudRAG deliberately sets num_ctx=2048 on every embedding call.
Live checks at that configured limit accepted 2,048 tokens and rejected 2,049
with HTTP 400. This documents the tested configuration, rather than claiming
every possible runtime configuration has been tested.

## Verification evidence

The pinned tokenizer has 30,522 vocabulary entries. Each token ID matches the
installed GGUF vocabulary after its BERT representation conversion (regular
tokens carry a word-start marker; continuation pieces omit ##). Special-token
IDs match. Runtime counts match four diverse probes, all 24 document chunks,
and all 15 benchmark queries. Finite, nonzero 768-dimensional vectors were
returned for every corpus and query input.

Machine-readable evidence is in embedding-verification.json. Full local vectors
are in data/generated/embeddings-local.json, ignored by Git. This artifact is
an embedding verification output, not a Qdrant collection or retrieval score.

## Provider behavior

backend/src/embeddings/ollamaEmbeddingProvider.js:

- Rejects draft profiles, tokenizer mismatches, empty inputs, and over-limit text.
- Adds search_document: or search_query: exactly once in provider preprocessing.
- Checks installed model digest and metadata before each batch, then checks the
  digest again after inference; discards results if the mutable tag changed.
- Sends truncate=false and an explicit configured context size.
- Validates vector count, dimensionality, finite values, and processed token count.
- Supports up to 16 inputs per provider call (the verification script batches 8).
- Reports timeout, cancellation, oversized input, digest mismatch, invalid
  responses, and HTTP failures as explicit error codes.

Model digest checks bracket requests; they are not an atomic model-registry lock.
Do not mutate installed model tags concurrently with ingestion. No collection
compatibility check can run until Qdrant is introduced.

## Reproduce

Run from D:\Projects\CloudRAG with Ollama running:

```powershell
ollama pull nomic-embed-text:v1.5
npm run embeddings:verify
npm run validate
npm test
npm run chunks:preview
```

The live verification resolves the installed model, validates vocabulary and
runtime behavior, embeds the whole current corpus and benchmark, writes evidence,
and only then promotes config/embedding.local.json. The ordinary unit tests
mock transport for failure scenarios; the verification command exercises the
real local runtime. Thirty-four automated tests currently pass.

The verification command accepts OLLAMA_BASE_URL if your local server uses a
different endpoint. Ollama's model download uses its own model storage, separate
from the project source folder.

## Next step

Qdrant ingestion and retrieval evaluation are now implemented. See qdrant.md and
retrieval-results.md. Successful embeddings alone do not establish retrieval quality.
