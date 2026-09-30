# Phase 1 acceptance and retrieval-gap review

Reviewed on 2026-09-30 (Day 1). **Milestone 1 implementation acceptance is
satisfied.** The known retrieval limitation has been investigated and remains
visible in the unchanged development baseline. Milestone 2 has not started.

## Acceptance against the frozen plan

The original plan requires measured retrieval, not a specified minimum recall.
Completion therefore means the engineering invariants and measurements below
are demonstrated; it does not mean perfect retrieval or readiness for arbitrary
AWS questions.

| Frozen requirement | Verification |
| --- | --- |
| Pinned corpus, canonical URLs, stable evidence IDs | Source hashes, schemas, selectors, and benchmark references pass `npm run validate`: eight documents, fifteen labels, fifteen questions |
| Deterministic valid UUIDs and preserved Markdown/HCL | Chunker tests verify UUID identity, heading hierarchy, intact fences, and repeatability |
| Oversized chunks fail visibly; no silent truncation | Chunker failure tests and live embedding boundary report in `embedding-verification.json` |
| Recorded embedding identity and compatible Qdrant | Ready digest-pinned profile, dimension/distance checks, durable collection profile, and live readiness validation |
| Serialized re-ingestion and safe stale removal | Failure-ordering and locking tests; live stale-point/repeat report in `ingestion-verification.json` |
| Direct, paraphrase, cross-section, and unsupported questions | Benchmark validation confirms all four categories |
| Hit/Recall at K=1/3/5 and retrieval latency | Three warm trials, 45 queries, with K=8 also reported in `retrieval-results.json` |

The acceptance review reran source validation and all 34 automated tests;
both passed. The live diagnostic also validated collection readiness before
querying all 24 points. No corpus, embedding profile, collection points, benchmark
ground truth, or production ranking was changed during this review.

## Diagnosis of s3-12

Original question: What does AWS recommend to prevent public bucket access,
and which Terraform example configures the protections?

| Diagnostic query | First AWS guidance rank | Terraform example rank |
| --- | --- | --- |
| Original combined question | 13 | 1 |
| AWS recommendation clause alone | 2 | 3 |
| Explicit S3 security best practices / Block Public Access | 1 | 6 |
| Terraform example clause alone | 8 | 1 |

Full scores, all-point rankings, exact queries, configuration identity, and
inspected chunks are in `retrieval-gap-review.json`. Reproduce with
`node backend/scripts/reviewRetrievalGap.js` from the repository root; this
overwrites only the diagnostic report and temporarily holds the normal CLI lock.

Manual inspection confirms the first AWS guidance chunk contains the recommendation
to use S3 Block Public Access and discussion of policy/ACL checks. The second
contains additional monitoring and organization-level guidance. The Terraform
example contains all four public-access block flags set to true, with its HCL
fence preserved.

The evidence is indexed, compatible, and sufficient for the requested recommendation.
The combined dense query ranks other Terraform chunks above it. The diagnostic
query variations support a hypothesis that the two requests compete in a single
query embedding; they do not isolate the embedding model or chunk size as a
proven causal explanation. Merely raising K from 5 to 8 does not recover it.

## Decision and next boundary

Preserve the measured baseline and the existing default K=5. Do not turn these
handcrafted diagnostic query variations into benchmark improvements or hardcoded
rules. No improved recall or validated abstention is claimed.

If retrieval tuning is the next task, test generic query decomposition and merged
evidence selection against the original development benchmark and a separately
authored evaluation set excluded from tuning. Explicitly measure whether both
requested sources and necessary facts survive the final context budget. Query
decomposition is a candidate supported by this diagnosis, not an implemented fix.

Phase 1 is complete as a measured retrieval baseline with a documented limitation.
The next milestone is local generation with citations and abstention; its answer
layer must account for incomplete evidence. A nearest-neighbor score alone cannot
justify answering unsupported questions. Starting that milestone is a separate
task; this review adds no generation, UI, streaming, or deployment.
