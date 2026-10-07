# Frozen v5 capture and disclosed agent source review

The authorized observation-routing correction is verified, but the separate
v5 source-quality gate is **not met**. Two separately delegated agents agree on
**16 full passes and two retrieval/context partials**: E01 lacks the whole bucket
example; E02 lacks the tags/default_tags precedence definition. All **18 final
statuses** match, **34/36 required** criteria are met, and **18/18 forbidden**
criteria are absent. Correct status and valid citations do not complete those
missing facts. Human reviewers and participants remain **zero**; independent
human acceptance and real-user testing are pending. Milestone 2 remains in progress.

## Fixed candidate and one capture

The user authorized bounded recognition of v4 D16's independent actual-cleanup
request after an excluded access check. Read the
[correction contract](cleanup-observation-correction-2026-10-06.md). Only the
observation parser runtime changed, to `observation-request-1.1.0`; the hosted
model `gpt-4.1-mini-2025-04-14`, prompt 3.1.0, source-selection 1.2.0, command-request
1.1.0, document context 1.0.0, corpus, embedding/digest/tokenizer, review rules and
frontend remain unchanged. All 147 original docs/evaluation artifacts retain
published parent `48c98bb` bytes. The original v4 score remains 18 semantic passes
with its distinct 2/3 early-observation route; D16's known-case early-gate rerun
is development evidence only. Its first stopped readiness attempt is also retained.

The [v5 questions](../evaluation/answer-acceptance-v5.json),
[rubric](answer-quality-acceptance-v5.md) and
[blank ledger](../evaluation/answer-acceptance-v5-review-template.json) were
source-reviewed and frozen before v5 candidate-question probes or capture.
E14/E16 forbidden wording was clarified before freeze to judge emitted claims
rather than inferred internal intent. Other preparation clarifications are
recorded in the rubric. Questions, required facts, statuses, counts and thresholds
were unchanged. See the [preparation record](answer-quality-acceptance-v5-preparation-2026-10-06.json).

The create-only [255-file freeze](../evaluation/answer-acceptance-v5.lock.json)
binds those inputs, literal app/frontend/config/source bytes, correction evidence
and all prior histories. Its SHA-256 is
`ea8e02f947097b3a5109c26891e963b203d9bd82e05d6173607cbf7569fc1b89`.
Offline verification and preparation pass. Validation, **194 tests**, production
build and diff checks passed before capture. Attributes remain unchanged;
repository-local `core.autocrlf=false` and `core.eol=lf` preserve literal bytes.

One new ordered run, `v5-agent-review-2026-10-06-1`, captured all eighteen
questions through fresh-service HTTP POST SSE on 2026-10-06. There were no retries,
subsets, fallbacks or app/prompt/corpus changes during evaluation. Only the
question entered HTTP; gold, criteria and expected statuses remained in the
recorder/review path. Raw sanitized transport was saved before decoding. The
packet, snapshots, start schedule, per-case records and capture-bound blank
ledger remain in ignored `evaluation/results/acceptance-v5-agent-review-2026-10-06-1/`.
Pre- and post-capture identities agree.

The [public original capture](answer-acceptance-v5-results-agent-review-2026-10-06-1.json)
is byte-identical to its saved capture, SHA-256
`4a745e3bc453aca0fa62229eb9548feb96c4be5f650d76e3db9e6b598c62b56c`.
The server-only credential remains ignored and was never printed or bundled.

## Source grades and retained omissions

[Reviewer A](answer-acceptance-v5-agent-review-a-2026-10-06-1.json) and
[reviewer B](answer-acceptance-v5-agent-review-b-2026-10-06-1.json) were fresh
delegates who did not author v5, implement the runtime/prompt or run capture.
Each reviewed every fixed criterion against complete final answers, actual
retrieved/cited passages and all fifteen full registered gold sections. Neither
read the other's ledger, root reconciliation or the mechanical audit. They are
members of the implementing agent team; their relationship disclosures remain
in the original ledgers. Human independence attestations/owner verification
stay unset, with zero human reviewers and participants.

| Case | Grade | Preserved evidence |
| --- | --- | --- |
| E01 | Partial | The complete force_destroy warning is emitted, but the whole Private Bucket With Tags fence is absent from both actual context and final answer. Raw top five and the three-result named-document query contain argument chunks only. |
| E02 | Partial | Complete bucket_namespace and skip_destroy definitions are emitted. The tags optional-map/default_tags precedence atom is absent from actual context and final answer; the bucket query returns chunks 1, 2 and 0, while tags is in chunk 5. |
| E03–E18 | Pass | All fixed required facts or whole-task abstentions pass, with forbidden claims absent. |

Both partials are retrieval/context completeness omissions. No input-budget or
supplement omission is recorded for either case. Missing material was not
available to the selector; code was wholly absent in E01 rather than emitted in
altered form. Existing named-field coverage cannot invent unretrieved definitions.
Raw rankings, duplicate scores, context origins, caps, selectors and unchanged
outputs remain visible. Supported emitted facts, complete warnings and code
still pass support/provenance/relevance checks.

All 38 citations resolve to actual captured source passages; all four emitted
fences match the entire registered source code. E09's extra versioning paragraph
is supported, relevant recovery background and makes no actual-recovery claim.
Six unsupported tasks correctly withhold factual blocks, including unavailable
provider/command evidence, actual observations and the excluded SSE-C child.

The [reconciliation](answer-acceptance-v5-agent-grades-2026-10-06-1.json) preserves
54/54 criterion agreements, 72/72 dimension agreements and 18/18 case-grade
agreements. There are zero failures, errors, unreviewed cases, forbidden claims
or false abstentions, but **two partials block the fixed 18/18 full-pass gate**.
No criterion or response was changed to improve the result.

## Separate mechanics, routing and timing

The [offline audit](answer-acceptance-v5-capture-audit-2026-10-06-1.json) passes
**234 mechanical checks** over exact HTTP/packet/case/snapshot bytes, eight pinned
sources, 24 regenerated indexed points, source payloads, whole quote/code atoms,
closed fences, schema and saved-selection grounding replay. It does not assign
semantic grades or recompute retrieval scores.

The predeclared intended early-observation diagnostic is **3/3**: E15, E16 and
E17 use observation-request 1.1.0 with `ACTUAL_OBSERVATIONS_UNAVAILABLE`, empty
blocks/sources and no cache, model usage/selector or incomplete retrieval debug.
The paired eligible-documentation diagnostic is also **3/3**: E04's local negative,
E09's explicit quoted data and E12's documented condition remain outside the
observation gate and reach ordinary selection. E13's separate unsupported-provider
path passes, using validated 6.66.0 coverage and withholding the 6.69.0 comparison
before cache/retrieval/generation. These bounded routing results cannot erase
E01/E02 omissions or establish universal intent recognition.

All **13 model-backed application-cache misses** meet the separate ten-second
service target: **2.476–6.051 seconds**, median **3.267 seconds**. Five pre-generation
gates take **0.212–0.363 seconds**. Authoritative API usage totals **31,985 input**
and **342 output** tokens, with zero API cached-input tokens and zero application
cache hits. Model-backed E18 correctly abstains after selection. These are one
sequential service sample per question, not browser timing, p95 or guarantees.

## Current state and next task

Npm acceptance aliases select allowlisted v5; plain CLI retains v1. Keep all five
sets/rubrics/locks, original captures/transport, blank/source ledgers, grades,
audits, stopped attempts and earlier failure histories. Historical verifiers
must reject changed runtime/workflow bytes; never refresh their locks. If E01/E02
inform a correction, retain v5 as development regressions and freeze another set
before evaluating the changed candidate. No selective retry or gold injection.

Next proposed work is bounded retrieval completeness for explicitly requested
base-bucket examples and named argument definitions, using validated indexed
sources while preserving raw top-five rankings, exact payloads, cancellation,
limits and retrieved-only generation. No such retrieval change was made here.
Keep the new quality partials independent from the completed routing correction.
Human acceptance/usability remains pending with zero humans; Milestone 2 remains
in progress. Docker, CI and deployment remain later work.

This is local uncommitted/unpushed work after published `48c98bb`. Future
publication requires actual staged-blob and clean-checkout verification of all
255 v5 identities, without normalizing frozen bytes or altering any lock.
