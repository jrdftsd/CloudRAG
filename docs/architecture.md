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
hosted embeddings, a compatible hosted collection, deployment,
and persistent quotas/budgets.
Hosted answer generation was brought forward into Milestone 2 by subsequent
user authorization; it does not move embeddings or Qdrant off this machine.

## Milestone 2 implementation
Started on 2026-10-01 (Day 2). The local application adds an Express POST SSE API, pinned Qwen generation, cited answer blocks, conservative scope/completeness checks, Stop generation, and React source/retrieval views. Sources remain the existing raw top-five ranking. See local-rag.md for exact behavior and limitations. Development smoke checks and manual source review precede a broad quality claim; Docker, CI, hosting and deployment remain later milestones.

## Product follow-up direction

On 2026-10-01 the user requested continuation of a focused S3 Terraform change-review
workflow. See [product-direction.md](product-direction.md) and the synthetic
[review validation kit](review-validation-kit.md). The first bounded
[versioning review](versioning-review.md) is implemented using explicit form
inputs and a deterministic source-backed rule. It selects verified evidence
directly, independently of generation and vector search. Arbitrary file parsing,
provider detection, broader project requirements, and further review rules remain proposed.
An implemented follow-up adds a similarly independent
[public-access requirement review](public-access-review.md): explicit proposed
flags and a user-selected requirement, verified evidence, and per-flag comparisons.
The third bounded [retention review](retention-review.md) compares explicit
noncurrent age/count settings with a user-supplied exact threshold. It distinguishes
current-object expiration from old-version cleanup, preserves unknowns, and
checks the existing Terraform and AWS evidence independently of generation.
It does not verify rule activation, filters, effective deletion, or other bucket contexts.
Milestone 2 still needs broader answer-quality acceptance. The tested hosted
profile now addresses fresh-answer speed in development checks. The existing
retrieval baseline remains unchanged. Packaging,
CI and deployment have not started.

On 2026-10-02 the user authorized OpenAI key setup and a hosted source-selector
experiment. The [hosted CLI adapter](hosted-inference.md) is implemented with
the same validated source-copying contract, and 97 offline tests pass. The model
lookup and structured generation now succeed with the replacement credential.
Hosted prompt 3.1.0 records 23 full passes, one MFA-detail partial, and a 2.34s
median across 20 model-backed development requests. Independent acceptance
remains pending. That credential-verification follow-up retained local Qwen 7B and
does not move embeddings, Qdrant or the application to hosted infrastructure.

The user then authorized hosted app activation on 2026-10-03. The local backend
now selects OpenAI by default; an explicit start:local command selects Qwen 7B.
The UI displays the provider and hosted data/cost notice. Startup controls fixed
profiles; HTTP accepts only questions. No fallback/retry is added. Validation,
99 tests and build pass. See [activation checks](hosted-app-activation-2026-10-03.md).
