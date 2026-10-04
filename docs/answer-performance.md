# Local answer performance and development review

Current follow-up: [source-selector inference decision](selector-inference-decision.md).
The sections below preserve the earlier paraphrase-based experiments. Both smaller
models were retested with the final extractive protocol and rejected again for
completeness/abstention regressions. The default remains 7B; choose a hosted or
GPU-capable inference path before making a fresh-answer latency promise.

2026-10-01, Day 2. The Ryzen 5 5500GT machine runs Ollama generation on
100% CPU, as reported by `ollama ps`. Retrieval is a small part of answer time;
prompt evaluation and output decoding dominate. Integrated graphics do not
establish that this installation can accelerate the model.

## Implemented improvements

- Compact structured responses select source IDs and example IDs. The server
  copies exact original examples and citation excerpts, reducing generation work.
  Draft text is limited to two blocks, each at most 800 characters, with brief
  explanations requested in the prompt. Any draft fence accompanying an example
  selection is replaced by the chosen source's original fence, avoiding duplicates.
- A process-local cache holds at most 32 validated answers for five minutes.
  The key includes the exact question, generation profile, prompt, public schema,
  dataset identity, and embedding identity. Hits still check current corpus,
  collection readiness, and generation-model digest. Abstentions are not cached.
  Restarting clears the cache; similar wording is a separate request.
- The UI labels cache hits and elapsed time. New answers still wait for complete
  citation validation; live progress and cancellation remain available.
- Provider diagnostics separate loading, input evaluation, and output decoding.

The unchanged retrieval pipeline searches the original raw top five chunks.
No source byte, chunker, embedding, collection, or retrieval benchmark was changed.

## Smaller models rejected

The pinned 1.5B candidate incorrectly abstained on supported versioning and
public-access requests in the original protocol. The 3B candidate was faster,
but a broader review found an answer directly contradicting the selected
versioning warning: it claimed an enabled bucket could become unversioned by
setting `Disabled`. It also named the noncurrent-expiration block instead of
the requested `noncurrent_days` field and failed to explain blocking versus
ignoring public ACLs. See `speed-quality-results.3b-rejected.json`.

An earlier 3B smoke trial invented an MFA-delete CLI command while attaching a
real, irrelevant quote. A generic command-evidence gate now rejects CLI/command
requests when the retrieved content contains no actual command. This gate does
not prove that a retrieved command answers every possible command request.

The default remains pinned Qwen 7B. Candidate profiles and reports are historical
development artifacts, not recommended production configurations.

## Measurement method and limits

`npm run evaluate:speed` runs seven development questions against real local
Ollama and Qdrant, immediately repeating each question through the same service.
`speed-quality-results.json` records first-answer latency, provider timings,
repeat latency, cache status, answer equality, text, and citation mappings. Raw
source details remain ignored under `evaluation/results/`.

Questions and observations influenced implementation; this is not held-out
accuracy testing. Cache hits must be reported separately from new-question
latency. Model loading and prompt reuse are uncontrolled, so comparisons with
the original 7B observations (64.4s versioning, 42.8s public access) are individual
development observations, not controlled percentiles or a universal speedup.
The first three questions in the intermediate 2.2.0 7B run reused earlier prompts:
provider input evaluation took only about 0.14–0.15s. They are service-cache
misses with a warm Ollama prompt, not evidence of fresh-question latency.
The fourth question required about 35.5s of input evaluation alone. That run is
preserved in `speed-quality-results.7b-development.json`; it also exposed a false
abstention and an incorrect public-ACL distinction. The final prompt puts the
question after the evidence, explicitly preserves negations, and limits example
selection to requests for examples or configuration. Final measurements are
recorded separately in `speed-quality-results.json`.

Citation provenance and copied-code checks do not establish semantic correctness.
Manual review compares each answer with its exact selected sources. A faster
model that fails this review is not promoted to the default.

Reliable low latency for new questions remains a future hardware/provider
decision if CPU inference stays too slow. No hosted provider or deployment was
introduced. The product's purpose is answering against a pinned, inspectable
documentation corpus with traceable citations; speed still affects its usefulness.

## Final measured results and manual review

Pinned Qwen 7B, prompt 2.3.0, real CPU Ollama and Qdrant. All seven first responses
were answered and all repeats returned identical cached answers. New prompt
evaluation dominated this final run; unlike the intermediate 2.2.0 run, these
are not fast reused-prompt observations. These are seven observations, not p95.

| Question | Service miss (s) | Answer cache hit (s) | Provider input evaluation (s) |
| --- | ---: | ---: | ---: |
| versioning | 54.5 | 0.18 | 39.3 |
| public-flags | 44.11 | 0.24 | 33.61 |
| kms-fields | 39.86 | 0.18 | 32.63 |
| noncurrent-days | 42.82 | 0.21 | 34.91 |
| cannot-unversion | 57.82 | 0.23 | 46.91 |
| private-tags | 41.7 | 0.18 | 29.86 |
| public-acl-behavior | 43.93 | 0.18 | 35.7 |

Manual review against the exact selected sources:

- Versioning: dedicated resource and copied `status = "Enabled"` example agree.
- Public access: all four flags are true in the copied example. The prose still
  contains an awkward inline resource summary; use the complete fenced example.
- KMS fields: `kms_master_key_id` is correct, but the answer omits the algorithm
  setting and nesting details available in context. This is a partial answer.
- Noncurrent retention: correctly names `noncurrent_days` within
  `noncurrent_version_expiration`.
- Unversioning: correctly says no and preserves the Enabled/Suspended-to-Disabled
  restriction, fixing the earlier false answer/abstention.
- Tags: the bucket/tag example is copied exactly.
- Public ACLs: the core distinction is now correct: blocking rejects new public
  ACL settings; ignoring allows them to be set but disregards their permissions.
  The response mentions existing ACLs and does not fully explain the treatment
  of newly set ACLs or the unchanged persistence of existing ACLs.

Status agreement is not completeness. The partial KMS answer and ACL nuances
remain review items for a separate held-out human evaluation. Cache validation
checks provenance and compatibility; it does not independently validate meaning.

A development trial with a strict single-paragraph regex failed to finish a KMS
response within 800 output tokens. That trial was rejected and the restriction
removed; failed responses were withheld and were not cached.

Five unsupported smoke questions still abstain without model inference under
the final configuration; see `abstention-checks.json`. The corpus ranking gap
remains unchanged. Source integrity, all 53 tests, the production build, and the
final 151665-ID tokenizer/runtime parity check pass.

The cache is a useful latency improvement for repeated questions. Fresh answers
still take roughly 40–58 seconds here; this is too slow to claim a competitive
general user experience. Faster inference hardware or a deliberately authorized
hosted generation profile remains the next substantial latency decision.

Final app verification: the browser showed the same noncurrent-retention answer
and a Cached 0.2s repeat. Cached C1 opened the exact source passage, provider
v6.66.0 URL, revision, and quote. The first browser answer took 8.0s with Ollama
prompt reuse; this is separate from the fresh-prompt 40–58s development run.
Live HTTP cancellation under the final profile reached Qwen, released the lock,
and recovered readiness. Server stderr is empty. The local app remains running
at http://127.0.0.1:3001. Changes remain uncommitted.
