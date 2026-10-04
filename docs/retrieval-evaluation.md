# Retrieval benchmark contract

evaluation/s3-retrieval.json contains 15 questions: five direct, four paraphrased,
three cross-section, and three out-of-corpus. Ground truth refers to stable
evidence labels; the registry maps these labels to pinned source text.
Record any benchmark edits with a new benchmarkVersion and review ground truth.

## Evidence-level metrics

K counts the **raw ranked chunks** returned by Qdrant. Let R be the unique set
of evidence IDs attached to those top-K chunks; let G be relevantEvidence.
Do not deduplicate before truncating the ranking to K.

For answerable questions:

```text
Hit@K = 1 if intersection(R, G) is nonempty; otherwise 0
Recall@K = size(intersection(R, G)) / size(G)
```

Macro-average each metric over the 12 answerable questions only. Report results
for K=1,3,5,8, with per-category breakdowns and per-question rankings. Duplicate
chunks with the same evidence label contribute only once to the numerator.
duplicateEvidenceCount@K = returnedChunkCount - uniqueEvidenceCount.

These are evidence-label metrics. Retrieving one chunk of a long section does
not prove it contains every fact needed to answer the question. Manually inspect
the returned chunk text and record evidence sufficiency before interpreting high
scores as strong grounding. More granular labels can be added deliberately.

## Out-of-corpus questions

Their relevantEvidence is empty, so Recall@K is undefined. Do not assign zero
or one and mix it into answerable macro averages. Record their ranked sources,
scores, and latency separately. Mentioning RDS or EKS in a source does not make
provisioning questions about those services answerable.

Vector search normally returns nearest neighbors even for unsupported questions.
Similarity is not calibrated confidence, and mean similarity is not an accuracy
metric. Report top score and score distributions for diagnostics; do not claim
abstention until a decision rule is calibrated and evaluated separately.

## Measurement protocol (implemented and executed)

- Record corpus/benchmark versions, model digest, profile fingerprint, collection
  profile, chunker version, runtime versions, hardware, and run timestamp.
- Fetch one ranking of up to eight chunks per query for comparable K metrics.
- Measure query embedding, vector search, and combined retrieval latency using
  a monotonic clock. Exclude ingestion from query latency.
- Separate warm-up/cold-start observations from steady-state trials. Record raw
  timings and summaries (median and p95), with trial count and cache policy.
- Retain per-question point IDs, evidence IDs, scores, latency, and sufficiency
  notes. Generated raw results live in evaluation/results, ignored by Git.
- Publish a reviewed aggregate report with the exact profile and reproduction
  steps under docs. Keep tuning and held-out questions separate when expanding
  the benchmark; the initial 15 questions are a development baseline.

No fabricated rankings, mock embeddings, or scores count as milestone acceptance.
The first run is recorded in retrieval-results.json and summarized in
retrieval-results.md. Raw trials live in evaluation/results/retrieval-latest.json.
The evaluator runs three warm trials with one excluded warm-up query and no
application query cache. Embedding latency includes model/profile checks;
collection readiness validation occurs before the timed trials.
