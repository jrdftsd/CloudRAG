# First retrieval baseline results

The benchmark ran against 24 chunks from eight pinned documents, using the
verified local Nomic v1.5 profile and Qdrant 1.19.1. There are 12 answerable and
three out-of-corpus questions. Three warm trials produced 45 measured queries,
with one preliminary embedding/search excluded. There is no application query
cache. See retrieval-results.json for the timestamp, hardware, versions, profile,
per-question rankings, and category breakdowns.

## Evidence-level quality

| K | Hit@K | Recall@K | Mean duplicate evidence count |
| --- | --- | --- | --- |
| 1 | 91.7% | 79.2% | 0.00 |
| 3 | 100% | 95.8% | 0.50 |
| 5 | 100% | 95.8% | 1.25 |
| 8 | 100% | 95.8% | 2.75 |

Metrics are macro-averaged over answerable questions only. K counts raw ranked
chunks; evidence labels are deduplicated only when calculating recall. These
results concern this small development benchmark, not unseen broad AWS questions.

## Warm local latency

| Stage | Median | p95 |
| --- | --- | --- |
| Query embedding and model checks | 61.8 ms | 82.9 ms |
| Qdrant search | 13.4 ms | 29.7 ms |
| Combined retrieval | 76.0 ms | 100.4 ms |

Collection readiness checks occur before the timed trials. These are end-to-end
client timings for the named stages, including local HTTP and provider checks;
they are not server-only timings. No controlled cold-start result is claimed.

## Manual inspection and limitations

- s3-02 (enable versioning): the dedicated enabled-versioning example is second.
  The first chunk is a deprecated bucket argument that points to the dedicated
  resource. This explains the top-one evidence-label miss and highlights the need
  to handle deprecated guidance carefully in later generation.
- s3-10 (versioning plus public-access settings): both required Terraform examples
  appear in the first two results and retain the expected HCL code.
- s3-11 (noncurrent expiration behavior and syntax): the Terraform configuration
  section and AWS lifecycle guidance appear in the first two results.
- s3-12 (AWS recommendation plus Terraform public-access example): the Terraform
  example is first, but AWS_S3_PUBLIC_ACCESS_GUIDANCE is absent from the top eight.
  Increasing K from three to eight adds duplication without recovering this
  evidence. The answer would lack its requested independent AWS guidance.

Evidence-label success does not guarantee every necessary fact is present in a
retrieved fragment. These representative results were inspected; a full
claim-by-claim answer evaluation has not been performed because generation is
not implemented.

Unsupported RDS, EKS, and Azure questions still receive nearest-neighbor S3
chunks. Their top scores are approximately 0.611, 0.595, and 0.627 respectively;
these are similarity diagnostics, not confidence probabilities. No abstention
threshold has been validated, and unsupported questions are excluded from
Hit/Recall aggregates.

## Next engineering decision

Use K=3 as a candidate for the current corpus: it matches top-five/top-eight recall
with fewer duplicate chunks. The existing runtime default remains five pending
a deliberate configuration decision. Before generation, investigate the missing
AWS guidance with source diversity, finer evidence boundaries, or hybrid retrieval.
Preserve this baseline and add held-out questions before claiming improvement.

Raw results are in evaluation/results/retrieval-latest.json (ignored by Git);
the committed-size summary and this report document the measured baseline.
No fabricated rankings or embeddings were used.

## Follow-up diagnosis

The Phase 1 review confirmed that AWS guidance is indexed but ranks 13th for
the combined question, 2nd for its AWS-only clause, and 1st for an explicit
Block Public Access guidance query. See phase-1-review.md and
retrieval-gap-review.json. These are diagnostic probes; the baseline and runtime
ranking remain unchanged.
