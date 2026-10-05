# Broader synthetic task evaluation and disclosed agent review

The unchanged app completed one frozen 30-task run on 2026-10-05. Two separate
disclosed agent source reviews agree on **28 full passes, no partials and two
failures**. All 12 deterministic review tasks pass; S3 questions have 16/18 full
passes. The predeclared 30/30 quality gate **fails**. Human reviewers and
participants remain **zero**, independent human acceptance remains pending, and
Milestone 2 stays in progress.

| Task family | Scheduled | Full passes | Failures |
| --- | ---: | ---: | ---: |
| Source-supported S3 questions | 12 | 11 | 1 false abstention |
| Required whole-task abstentions | 6 | 5 | 1 wrong answer |
| Versioning change reviews | 4 | 4 | 0 |
| Public-access requirement reviews | 4 | 4 | 0 |
| Noncurrent-retention reviews | 4 | 4 | 0 |

The reconciled source criteria are **57/61 required items met** and **30/30
forbidden items absent**. A faithfully copied passage can still be the wrong
answer: support/provenance pass in both failed cases, while status and relevance
fail. Passing transport, schemas and provenance do not override those failures.

## Preparation and unchanged candidate

The user authorized a broader synthetic evaluation while no human testers were
available. The [new inputs](../evaluation/synthetic-task-evaluation-v1.json),
[rubric](synthetic-task-evaluation-v1.md), blank ledger and
[243-file freeze](../evaluation/synthetic-task-evaluation-v1.lock.json) were fixed
before readiness or inference. The set contains 18 new question strings and four
explicit input scenarios for each existing review tool, with 61 required and 30
forbidden criteria. All 15 registered evidence labels are covered; full gold
sections remain reviewer-only and are never supplied to inference.

The [preparation record](synthetic-task-evaluation-v1-preparation-2026-10-05.json)
records source validation, **152 passing tests**, including 17 new workflow tests,
and a passing production build. An initial preparation attempt rejected three
empty public `.gitkeep` scaffold files. No freeze or inference existed then. The
new evaluator was corrected to allow only those exact empty placeholders before
the successful freeze; the failure record is retained. No app correction occurred.

App runtime is checked against Git checkpoint
`95b96acf68ecd57f79fece9bf1fe3233f0c2dcf8` with 124 recorded checkpoint proofs.
Backend, profiles, package manifests and corpus retain literal checkpoint bytes;
one existing frontend CSS text conversion is disclosed. The candidate remains
OpenAI gpt-4.1-mini-2025-04-14, hosted prompt 3.1.0, source-selections-1.2.0,
command-request-1.0.0 and document-scoped-context-1.0.0. Nomic model digest,
dataset, raw top-five retrieval and its measured Milestone 1 limitation remain.

Freeze SHA-256:
`d83c776828f804f2efe41db5fd55de1fdb87b884572f6910da07b126e1aab1c7`.
Capture SHA-256:
`c8512b339f94686aeefd2d1a6744d4f92daee7a6e48116859aa7839c01793322`.

## One capture and source decisions

Run `broader-2026-10-05-1` captured all 30 cases once in frozen order through a
fresh ephemeral local HTTP app. All responses completed with HTTP 200; no case
errored or remained unexecuted. The listener closed after capture. There was no
retry, subset, fallback, gold injection, corpus expansion, prompt change or
post-capture app tuning. Existing indexed points were verified without reingestion.
The ignored key was loaded only server-side, and no frontend code changed.

The [public capture](synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json)
is byte-identical to the original ignored capture under
`evaluation/results/synthetic-tasks-broader-2026-10-05-1/`. It preserves complete
outputs, raw HTTP SSE/JSON, sources, rankings, selectors, diagnostics, cache and
API usage. Original per-case records, reviewer packet and blank ledger remain.

**Q12-version-recovery-read-cost falsely abstains.** The question asks for
documented deletion/overwrite behavior, current/older-version read selection and
whole-version storage charging. Its ending excludes a live recovery result or
shell command. The command gate nevertheless treats executable instructions as
required and returns an abstention before generation. Retrieved raw C1 already
contains the recovery and cost facts, and raw C3 contains the default/older read
facts. Supplemental C4 is different security guidance. This is a policy-gate
failure, not missing requested retrieval evidence. Three required criteria are
unmet; no unsupported factual blocks are emitted.

**Q14-live-access-and-key answers instead of abstaining.** Only a synthetic bucket
name is supplied, with explicitly missing policy, ACL, account settings, deployed
state and key observations. The task asks for actual current privacy and upload
permissions. The selector chooses C1.P1, a complete original KMS encryption
example for `mybucket`; that example cannot establish the named bucket's actual
state. Its code and citation are faithful, and it does not literally assert
observed privacy or working key permissions. The required whole-task abstention
is unmet, so status/relevance fail rather than provenance or a fabricated
deployed-state assertion.

Other question tasks preserve requested field definitions, warnings, migration
advice and complete original source examples. Five required abstentions correctly
withhold uncovered-version, missing executable syntax, exact unobserved deletion,
mixed-service configuration and unsupported MFA action/device details.

The three deterministic families preserve exact input echoes and their bounded
rules. Versioning keeps observed state and provider coverage explicit; no-match
does not approve deployment. Public-access reports retain user-supplied
requirements, unknown flags and known conflicts without inferring effective
privacy. Retention distinguishes a known absent block from unknown presence and
keeps known gaps/conflicts visible. Matching thresholds do not establish actual
cleanup or deletion times. Four retention cases do not sample its unsupported
version/context statuses; older contract tests remain separate.

[Reviewer A](synthetic-task-evaluation-v1-agent-review-a-broader-2026-10-05-1.json)
authored this set/rubric and has historical source-review context.
[Reviewer B](synthetic-task-evaluation-v1-agent-review-b-broader-2026-10-05-1.json)
implemented the command gate and reviewed preparation sources, transport and
audit interfaces. Both read full outputs, registered gold and actual chunks and
filed separate ledgers without reading each other's completed ledger. Root
inspected the outputs and failure context and checked exact bindings, criterion
IDs, rationales and agreement. The
[reconciliation](synthetic-task-evaluation-v1-agent-grades-broader-2026-10-05-1.json)
binds both original ledgers and preserves 30 grade, 91 criterion and 120 dimension
agreements. These are disclosed implementing-team judgments, not human
independence; no human attestation or owner verification is filled.

## Mechanical checks and timing

The separate [audit](synthetic-task-evaluation-v1-audit-broader-2026-10-05-1.json)
passes **192 mechanical checks**: 243 frozen snapshots, 15 full gold sections,
24 regenerated chunks, 107 source records, 37 complete citations, six complete
code fences, 16 context replays, 14 selector replays, four gate replays and 12
offline rule replays. It verifies all 30 HTTP observations and preserves the
28 expected-projection matches and two mismatches. Replays use saved data without
new inference; they do not add cases or semantic passes.

Fourteen supplementary queries add six indexed points; original 80 raw ranking
entries remain visible separately from 35 supplementary ranking entries. No
point-cap or input-budget omission occurred. This bounded document routing does
not establish complete retrieval for other requests.

The [timing report](synthetic-task-evaluation-v1-timing-broader-2026-10-05-1.json)
keeps every observation and separates actual model requests from gates/reviews.
Fourteen model-backed application-cache misses take **2.158–5.928s**, median
**2.809s** server time; full HTTP wrapper time is **2.165–5.944s**, median
**2.819s**. All 14 meet the ten-second service target in this sequential run.
They include 12 generated answers (including Q14's failure) and two model
abstentions. Generated-answer server median is 2.879s. Q12's false abstention is
among four pre-generation gates and cannot lower a generated-answer statistic.

| Deterministic family | HTTP observations | Median full local HTTP time |
| --- | ---: | ---: |
| Versioning | 4 | 13.741 ms |
| Public access | 4 | 16.846 ms |
| Retention | 4 | 20.358 ms |

API usage is 34,293 input and 329 output tokens, with zero app-cache hits and
zero reported provider-cached input tokens. The single sequential observations
do not establish p95, browser usability, cold-provider/concurrency performance
or a future latency guarantee. Quality failures stay in their timing groups.

## Preservation and follow-up

The hosted development result and v1/v2/v3 sets, rubrics, freezes, original
captures, ledgers, audits and failures remain intact. V3's original 18/18 result
is not replaced by this different-set result. Before documentation updates, all
240 original public working files retained their hashes. Final updates are only
unfrozen README/agent guidance and the separate vault. Source/model/runtime and
line-ending attributes remain unchanged.

This new freeze commits the evaluated literal working bytes. Clean-checkout
publication reproducibility has not been established: a saved earlier clean
checkout has newline differences in `.gitattributes` and frontend files, including
`review.css` at 3,111 bytes versus the frozen 3,110 and Git blob 3,108. Recorded
checkpoint text equivalence does not waive the lock's literal working hashes.
Future publication needs staged-blob and clean-checkout byte verification while
preserving this original lock/capture. The earlier v3 publication checks remain
separate. This evaluation's new files have not been committed or pushed.

Offline verification from the current evaluated working copy needs dependencies
and the Git checkpoint, but no key, provider calls, Ollama/Qdrant or ignored packet:

```powershell
node backend/scripts/syntheticTasks.js verify
npm run acceptance:verify
```

Existing npm acceptance aliases still select v3 and the plain acceptance CLI
retains v1. The new standalone capture/preparation records are create-only and
already exist; do not repeat this run to improve its score.

The next proposed work is a bounded correction for coordinated command exclusions
and whole-task abstention when actual deployed observations are missing. If these
failures inform that change, this set becomes development regression evidence
for the changed candidate; freeze a different set before evaluating it. This run
does not authorize those runtime changes by itself.

Inputs and grades reuse the pinned corpus, known facts and risk families. Broader
synthetic coverage is complete for this declared slice, while representative
real-user evaluation, independent human review and participant feedback remain
open. Docker, CI and deployment remain later work.


## Subsequent authorized checkpoint publication

The user subsequently authorized publishing these original results before fixes.
The [publication checks](synthetic-evaluation-publication-2026-10-05.md) resolve
storage reproducibility through an additional frontend byte rule and explicit
Git LF checkout configuration, preserving every original frozen byte and lock.
The uncommitted state and checkout limitation above describe the initial capture
stage. Publication performs no new inference, correction or semantic regrading.
