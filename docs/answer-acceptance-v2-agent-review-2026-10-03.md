# Selected-field correction and v2 agent evaluation

The explicitly requested `status` definition now survives source expansion.
The separately frozen v2 run gives **15 full passes, two partials and one failure**.
Its 18/18 quality gate is not met. Milestone 2 remains in progress; independent
human acceptance and real-user testing remain pending, with zero humans/participants.

## Correction and verification

The user authorized the correction, regression checks, a new freeze and one
hosted capture. Protocol `source-selections-1.2.0` recognizes bounded explicit
bare-field requests from the actual retrieved Terraform catalog. A complete
list boundary prevents ordinary phrases such as `bucket versioning` from adding
unrelated definitions or causing a six-block answer to abstain. Complete source
code, warnings, dependencies, abstention and existing block limits remain intact.
Read the [correction contract](selected-field-coverage-correction-2026-10-03.md).

Offline replay reconstructs the original v1 A03 chunks and raw selector from
pinned bytes: the corrected expansion keeps four complete atoms, including the
Required `status` definition and all its values. The original three-block partial
is preserved. This is development postprocessor regression evidence, not new
inference or regrading v1. V2 B03 independently exercises a new question string
and fully passes its dedicated status/MFA field contract and complete warning.

Source validation, **116 tests** and production build pass. Grounding/streaming
tests include the correction and common-word exclusions. The corrected app is
running at http://127.0.0.1:3001; [local readiness checks](selected-field-app-readiness-2026-10-03.json)
confirm the pinned OpenAI profile, served build and HTTP rejection of a supplied
profile path. Those checks add no answer-generation call or browser timing claim.

## Frozen run and source grading

[V2 questions](../evaluation/answer-acceptance-v2.json),
[rubric](answer-quality-acceptance-v2.md) and blank ledger were finalized before
inference. The [lock](../evaluation/answer-acceptance-v2.lock.json) binds 80 exact
public files, including original v1 artifacts. Preparation reviewed all registered
required facts, corrected the draft tmp-example date, clarified omission versus
false-claim grading, and recorded B10's known command-negation risk before freeze.
The [offline preparation record](answer-quality-acceptance-v2-preparation-2026-10-03.json)
contains no generated answers or semantic grades.

All 18 questions ran once in fixed order with normal raw top-five retrieval,
OpenAI `gpt-4.1-mini-2025-04-14`, prompt 3.1.0 and protocol 1.2.0. Freeze/source
checks passed before and after capture. No retry, fallback, question/criterion
change, gold injection, corpus edit or prompt/profile change occurred.

Two agents graded all 51 criteria separately without reading the other ledger.
Reviewer A implemented the acceptance workflow and reviewed compact code before
freeze. Reviewer B reviewed draft source criteria and previously graded v1.
Both disclose their relationships and continuous context. This is neither fresh
context nor independent human review. Root verified capture bindings, complete
rationales and agreement; the original ledgers remain unchanged.

Both agree on all 18 grades, all 51 criteria and all 72 dimensions: **29/33 required
criteria met**, four unmet; **18/18 forbidden claims absent**. All six required
abstentions pass. There is one false abstention among 12 answerable tasks.
Present emitted facts and provenance pass in every case; completeness and correct
abstention are graded separately. No case errored or remained unexecuted.

| Case | Grade | Retained failure |
| --- | --- | --- |
| B04 | Partial | Public-access `bucket` requiredness is in registered gold/config chunk 0, absent from the actual top five. `skip_destroy` and the full example are supported, but do not supply requiredness. |
| B10 | Fail | Retrieved C2 contains both wildcard meanings and API sequence. The lexical command gate mistakes “not a shell command” for a command request, abstaining before the model. |
| B11 | Partial | Top five omit AWS_S3_DURABILITY's default-read/older-version facts. Whole-object/three-object charging is present; generic recovery passages cannot replace the missing read contract. |

The two retrieval omissions retain the known ranking limitation. Stable evidence
labels identify sections, but retrieving one chunk of a section does not prove
its complete requested field coverage. No input-budget point was omitted in these
cases. Scores across v1/v2 are not a controlled before/after accuracy comparison:
the questions and coverage differ and reuse the same bounded corpus/risk families.

## Integrity, timing and preserved history

The [mechanical audit](answer-acceptance-v2-capture-audit-2026-10-03-1.json) passes
35/35 checks: 80 frozen snapshots, eight source hashes, 13 gold sections, 24
regenerated chunks, 80 saved source/ranking occurrences, 29 complete exact
citations, four whole code fences, 18 case bindings and 14 offline selector
replays. Four pre-generation gates also reproduce. These are not extra inference
runs or semantic passes. Expected-status agreement is 17/18 and does not erase B10.

Fourteen model-backed application-cache misses take **2.180–4.496 seconds**, median
**2.421 seconds**; all meet the ten-second target in this run. Eleven are answers,
three model abstentions. Four pre-generation gates are reported separately,
including the false B10 abstention. Usage: **30,117 input / 306 output tokens**,
zero application-cache hits and zero API-reported cached tokens. One sequential
service sample per question establishes neither p95, browser nor cold-provider
performance. Quality remains below its predeclared gate despite the timing result.

Raw artifacts: `evaluation/results/acceptance-v2-agent-review-2026-10-03-1/`.
Capture SHA-256: `b1527b36dfdce6dae513c944064272c92635668e9bfd0988f96f407d1dbad96d`.
Set SHA-256: `851e4a95a19118ec45ca857daa049f7f93a62e9c9eb065b6ddafb5322ca2ad4b`.
Lock SHA-256: `35c9cadaa78d5bfcc7af3a42423c350161bad8e82e3ef073c46960f7ca375745`.

Public evidence: [capture copy](answer-acceptance-v2-results-agent-review-2026-10-03-1.json),
[review A](answer-acceptance-v2-agent-review-a-2026-10-03-1.json),
[review B](answer-acceptance-v2-agent-review-b-2026-10-03-1.json),
[reconciled grades](answer-acceptance-v2-agent-grades-2026-10-03-1.json).

Original v1 questions/rubric/lock/raw/public reports retain their hashes and their
17-pass/one-partial result. V1 is now development regression evidence for this
changed candidate; verifying its old lock against current code correctly rejects
drift. The earlier 23-pass/one-MFA-partial development grades, initial credit
exhaustion, hosted nesting omission and protocol-1.0 failures remain preserved.
Sources, embedding identity, raw retrieval baseline and inference profiles stay
pinned. The key stays in ignored server-only configuration; no frontend change
loads it. Docker, CI and deployment remain later work.

Next implementation work is the command-negation gate and requested-evidence
coverage for B04/B11, preserving the measured raw retrieval baseline. If these
failures inform another candidate, keep v2 as development regressions and freeze
another set before evaluating it. Human acceptance/user testing remain pending
when reviewers or participants become available.
