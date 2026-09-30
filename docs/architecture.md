# Architecture and scope

The frozen Milestone 1 target is:

```text
Pinned S3 documents -> evidence selectors -> Markdown chunks
                    -> Ollama/nomic-embed-text -> Qdrant
Question -> same embedding profile -> Qdrant ranked chunks
         -> evidence-level retrieval evaluation
```

The repository implements the input contracts, Markdown chunking preview, and
verified local document/query embeddings. Vector ingestion, query retrieval, and the development benchmark are implemented.
The local embedding profile is ready and digest-pinned. Qdrant 1.19.1 runs as a
native Windows process with data under the D: project.

## Source corpus

Terraform sources cover aws_s3_bucket, aws_s3_bucket_versioning,
aws_s3_bucket_lifecycle_configuration,
aws_s3_bucket_server_side_encryption_configuration, and
aws_s3_bucket_public_access_block. Official AWS snapshots cover security best
practices, S3 Versioning, and data protection/durability.

The manifests pin exact source bytes. Terraform canonical URLs include the
provider version. AWS canonical URLs remain mutable; local snapshot hashes are
the reproducibility guarantee. External links inside source documents do not
automatically enlarge the corpus.

Only registered evidence sections are selected for the initial index. The complete
source files remain available for provenance. New indexed sections must be added
explicitly to the registry and considered when reviewing benchmark scope.

## Milestone acceptance

| Item | Status |
| --- | --- |
| Repository scaffold and pinned corpus | Complete |
| Four contracts and evidence registry | Complete |
| Fifteen-question benchmark and offline validation | Complete |
| Markdown chunking and UUIDv5 generation | Complete (offline preview) |
| Actual model digest and runtime input limit resolved | Complete; tokenizer/runtime checks pass |
| Embeddings with truncate=false | Complete; all chunks and questions verified |
| Qdrant profile validation and serialized ingestion | Complete; 24 points stored |
| Safe stale-chunk removal | Complete; live stale and repeat checks pass |
| Hit/Recall@1/3/5/8 and latency measured | Complete; see retrieval-results.md |

Milestone 1 implementation acceptance is satisfied. The development benchmark
exposes one cross-source evidence miss; its diagnostic review is complete in phase-1-review.md. The limitation remains in the baseline.
These metrics are measured on the small development corpus, not a broad held-out
quality guarantee.

## Later milestones

Milestone 2 introduces local grounded generation, citations, abstention, POST
streaming, and React. Chat history is initially display-only.
Milestone 3 adds reproducible Docker delivery and CI. Milestone 4 introduces
hosted embeddings, a compatible hosted collection, hosted generation, deployment,
and persistent quotas/budgets.
