# EmbeddingConfig and compatibility

config/embedding.local.json is a **verified ready profile** for the installed
nomic-embed-text:v1.5 model. Its full manifest digest is pinned, vectors are
768-dimensional, and the effective configured input limit is 2,048 tokens.

The upstream Nomic tokenizer vocabulary matches all 30,522 GGUF token IDs after
BERT representation conversion (word-start marker / continuation prefix).
Special-token IDs match. Runtime counts match four diverse probes, all 24 corpus
chunks, and all 15 benchmark questions. The runtime accepts exactly 2,048 tokens
and rejects 2,049 with truncate=false. See embeddings.md and the machine-readable
embedding-verification.json for the observed results.

For Nomic retrieval, documents and questions intentionally use distinct task
prefixes: search_document: and search_query:. Both use the same model and
embedding space. See the [Nomic model card](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5).
Verify the actual installed model and any Ollama template so prefixes are applied
exactly once. Do not treat the mutable model tag as a model pin.

truncate must always be false. Oversized input must fail rather than disappear
silently. See [Ollama's embedding API](https://github.com/ollama/ollama/blob/main/docs/api.md).

## Profile fingerprint

embeddingConfigId is SHA-256 of UTF-8 JSON for the profile with top-level
keys sorted lexicographically, compact separators, and no trailing newline.
All fields participate, including modelDigest, prefixes, dimensions, distance,
tokenizerRevision, preprocessingVersion, and chunkerVersion.
Hashing is implemented. Provider calls are implemented and check the model identity, template, metadata,
and token counts. Collection compatibility checks are implemented by the retrieval runtime. Draft fingerprints can appear in offline chunk previews, but these
artifacts are explicitly non-indexable; ingestion must require a ready profile.

Store the ready profile alongside the collection as a durable collection profile
artifact, and embed its fingerprint in every point payload. The future local
artifact path is data/generated/collections/cloudrag-local.json; preserve it with
the vector data, rather than treating it as an optional developer cache.

On ingestion or retrieval startup:

1. Reject draft profiles or a missing collection profile.
2. Resolve the actual model digest and compare the complete profile.
3. Inspect Qdrant collection vector dimensions and distance.
4. Verify point/profile fingerprints; filter queries to the expected fingerprint.
5. Fail visibly on mismatch. Never select a collection by its name alone.

The CLI runtime implements these readiness checks. There is no Express HTTP
readiness endpoint yet; a future API must reuse the same checks. A new model/profile requires re-indexing; two models with equal
dimensions do not thereby share an embedding space.
