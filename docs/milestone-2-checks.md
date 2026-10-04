# Milestone 2 development checks

2026-10-01 (Day 2). The local application is implemented, with development smoke
checks completed. These checks establish a working first version; they do not
calibrate broad answer quality or make the system ready for arbitrary AWS topics.

## Automated and live checks

The following records the initial application checks. Current validation after
the review tools, source-selection and hosted-activation follow-ups passes 99 tests
and all twelve schemas.
See [the separate quality evaluation](answer-quality-review.md): source/protocol
tests pass. The original paraphrase evaluation found an ACL contradiction and
incomplete answers; the [source-selection correction](source-selection-answers.md)
addresses these observed failures in development checks. Independent semantic
acceptance remains pending. Unsupported-provider coverage was also fixed and retested.

The subsequent [inference check](selector-inference-decision.md) preserves fourteen
cold-model candidate observations. Neither 1.5B nor 3B meets the quality floor or
the ten-second target, so the 7B default remains. Validation, 90 tests and build
pass; choosing the next hardware/provider path remains necessary.

On 2026-10-02 (Day 3), the authorized hosted-selector adapter adds seven offline
tests for prompt separation, schema compatibility, identity, budgets, refusals,
sanitized failures and cancellation. Validation, all 97 tests and production
build pass. The live model lookup returned HTTP 200, but the single generation
preflight returned HTTP 429 `credit_balance_exhausted`. No generation retries
or hosted quality/latency runs followed. Local Qwen 7B remains the default.
See [hosted inference](hosted-inference.md) and the preserved
[access report](openai-access-verification.json). Independent acceptance and
the fresh-answer speed target remain pending.

On 2026-10-03 (Day 4), a user-supplied replacement credential passes a separately
labeled model/generation preflight. The first hosted 24-case run has 22 full
passes and two partial results: missing outer KMS nesting and the known MFA
action-scope detail. A general hosted nesting instruction (prompt 3.1.0) corrects
the first omission. The separate final run has 23 full passes, one partial and
24/24 expected-status agreement. All seven critical regression cases pass.

The 20 model-backed requests in that final run take 2.12–2.78s (2.34s median).
Four policy/evidence gates skip generation; all application-cache lookups miss,
and API-reported cached input totals zero. These are sequential development
observations with network/load uncontrolled, not p95 or independent acceptance.
The final run's 28 citation quotes match the saved source content exactly.
See [source grades](hosted-inference-grades-2026-10-03.json).

A separate [live HTTP check](hosted-chat-transport-2026-10-03.json) verifies
sources/deltas/done, a 2.56s first KMS answer and a 0.68s identical cached repeat.
Cancellation at the generating stage restores readiness and releases the
collection lock; it may interrupt model verification before the Responses POST.
Validation, all 97 tests and build pass after the prompt correction. The default
app remains local Qwen 7B; hosted activation is a separate follow-up.

The subsequent user-authorized activation on Day 4 makes npm start select the
tested OpenAI profile, while start:local retains Qwen 7B. Two added tests cover
fixed startup profiles/HTTP input restrictions and sanitized billing failures with
safe readiness metadata. Validation, all 99 tests and production build pass;
the actual key is absent from frontend assets. Browser checks verify provider
display, hosted data/cost notice, exact ACL citations/revision/URL, complete KMS
nesting, retrieval diagnostics, cache display, Stop and recovery. Fresh browser
answers take 3.3s/2.7s; the identical ACL repeat is cached in 0.8s. The versioning
review still returns its deterministic restriction (10ms observed). In the final
rebuilt/restarted app, Stop readiness recovers and another fresh ACL answer takes
4.4s. Its cached repeat takes 1.2s. Browser fresh samples span 2.7–4.4s and cache
samples span 0.8–1.2s. See
[activation checks](hosted-app-activation-2026-10-03.md). These are development
observations; independent acceptance and real participants remain pending.

- `npm run validate`: eight pinned document hashes, fifteen labels/questions,
  and all six JSON schemas load and validate.
- `npm test`: 53 meaningful integrity, chunking, embedding, ingestion, grounding,
  token-budget, streaming, HTTP validation, and cancellation tests pass.
- `npm run build`: React production build succeeds.
- Generation vocabulary: 151665 official tokenizer IDs match the installed Qwen
  model. Runtime/local prompt counts match, including Unicode probes.
- Seven real development smoke questions match their expected response status:
  two answered and five abstained. See `answer-smoke-results.json`.
- Real POST SSE returned abstention for an EKS question. A second live Qwen
  response was aborted after model progress; readiness recovered and the
  collection lock released. See `chat-transport-verification.json`.

## Manual answer/source inspection

The versioning response names the dedicated `aws_s3_bucket_versioning` resource,
the `versioning_configuration` block, and `status = "Enabled"`, with citations
to S3_VERSIONING_EXAMPLE. These claims match the retrieved Terraform source.
The original response also included a code-example lead-in without inline code: the full example
is available in the source panel. That is a known presentation weakness;
matching expected status alone does not establish a polished answer.

The public-access response includes the copied resource block with all four
flags set to true: block_public_acls, block_public_policy, ignore_public_acls,
and restrict_public_buckets. Its C1 mapping is S3_PUBLIC_ACCESS_EXAMPLE. The
bucket reference assumes the bucket resource in the source example; this has
not been deployed or validated against an AWS account.

The combined AWS-recommendation/Terraform question abstains because its selected
context lacks the requested AWS source. The retrieval gap is preserved. RDS,
EKS, and Azure questions abstain under the explicit narrow scope policy. The
MFA-delete CLI-command question abstains because only links/topic mentions,
not the required command instructions, are indexed.

Measured generation is CPU-only and slow: the last smoke run took about 64.4s
for versioning and 42.8s for public-access configuration. Cache/loading state
is uncontrolled; these are individual smoke observations, not percentile claims.
Fast scope abstentions skip model inference. The known gap abstention still
performs retrieval before deciding the necessary source family is absent.

## Remaining quality work

The implementing agent has run a separate predeclared twelve-case set; independent
human review and a final acceptance set remain pending. Evaluate completeness, claim support,
unsupported in-corpus requests, and adversarial source/question text. Report
answerability, citation validity, semantic support, false abstention, and latency
separately. The current literal citation constraints do not prove entailment;
the smoke set is a development set and has been used during implementation.

For this first version, answer text is buffered until validation and then emitted
as complete SSE blocks. It is not live token-to-screen output. Conversation
history remains browser-only. Docker, CI and hosting have not started.

## Day 2 performance follow-up

The default stays Qwen 7B after rejecting smaller-model quality regressions.
Compact drafts select source/example IDs; original code and citation excerpts
are copied by the server. The empty-example presentation weakness is fixed.
A five-minute, 32-entry process cache makes exact repeated questions return in
0.18–0.24s in the final development run. Fresh answers still took about 40–58s.
Earlier fast service misses reused Ollama prompts and are reported separately.

The expanded seven-question review corrected two earlier errors, while exposing
partial KMS detail and remaining ACL nuances. It is a development review, not
held-out quality certification. See [answer-performance.md](answer-performance.md),
`speed-quality-results.json`, and `abstention-checks.json` for the current profile
and observations. The original seven-case smoke report is historical.
