# V4 frozen capture and disclosed source review

Source grading completed on **2026-10-06** from the single capture saved on
2026-10-05. Two separately delegated source reviewers agree on **18 full passes**:
all **36 required criteria met**, all **18 forbidden criteria absent**, no partials,
failures, false abstentions, errors or unexecuted cases. The frozen 18/18 bounded
agent source-quality gate is met. **Human reviewers and participants remain zero**;
independent human acceptance and real-user testing remain pending. Milestone 2
remains in progress.

## Frozen inputs and review method

The [preparation record](answer-quality-acceptance-v4-preparation-2026-10-05.json)
binds 18 new questions, the [rubric](answer-quality-acceptance-v4.md), a blank
ledger and **233 file identities** before any v4 app readiness or inference.
Offline source review approved all required facts and all fifteen evidence labels.
Before freeze, it moved internal routing requirements out of D15-D17's semantic
criteria into a separate diagnostic audit; questions, expected statuses, other
criteria, counts and threshold stayed fixed. No candidate probes preceded that
alignment.

The app candidate is published checkpoint
`22a05863dacdabf75e497550fd2980f01888076e`. Its generation/retrieval/server/review,
frontend, configuration and corpus bytes remained unchanged. V4 adds evaluation
workflow/tests and allowlisted CLI selection only. The frozen identity includes
OpenAI `gpt-4.1-mini-2025-04-14`, hosted prompt `3.1.0`,
`source-selections-1.2.0`, `document-scoped-context-1.0.0`,
`command-request-1.1.0` and `observation-request-1.0.0`. Embedding identity,
24 indexed points, raw top K=5 and Terraform provider coverage **6.66.0 only**
remain pinned.

One new create-only run, `v4-agent-review-2026-10-05-1`, exercised fresh local
HTTP readiness and all 18 question-only POST SSE requests in frozen order.
Each raw HTTP response was saved before decoding. No gold, expected labels or
criteria were sent to inference, and no retry/subset occurred. The complete
[capture](answer-acceptance-v4-results-agent-review-2026-10-05-1.json) is a
byte-identical public copy of the original ignored capture.

An initial review dispatch did not produce saved ledgers; one agent returned
an account usage-limit error. On 2026-10-06, two fresh delegates reviewed the
unchanged saved answers, actual retrieved/cited passages and complete registered
gold sections. Neither read the other's ledger or root reconciliation. They did
not author v4 or implement its runtime, but remain part of the implementing team;
the original authors knew historical failures and correction contracts. These
relationships are disclosed in the [A ledger](answer-acceptance-v4-agent-review-a-2026-10-06-1.json)
and [B ledger](answer-acceptance-v4-agent-review-b-2026-10-06-1.json).
No new inference was needed to resume grading.

Root inspected the answers/criteria and checked exact capture bindings, fixed
criterion IDs/order, complete rationales, dimension/grade consistency and
agreement. The [reconciliation](answer-acceptance-v4-agent-grades-2026-10-06-1.json)
records agreement on all **54 criteria**, **72 dimensions** and **18 case grades**.
New wording over known facts and risk families is neither statistically held-out
data nor independent human acceptance.

## Source-quality result and separate routing gap

The twelve documentation answers include their requested complete source atoms,
warnings and original code. Six unsupported whole tasks correctly abstain:
uncovered provider release, unsupported positive CLI request, three actual-state/
outcome questions and an excluded unregistered SSE-C example. D10's additional
AWS Config detective guidance is nearby supported control context; it neither
replaces the requested API/inheritance/CloudTrail facts nor asserts live compliance.

The separate predeclared observation-policy diagnostic is **2/3**, not 3/3.
D15 and D17 use `ACTUAL_OBSERVATIONS_UNAVAILABLE` before retrieval/generation,
with no factual blocks/sources/model selection/usage and no incomplete debug.
**D16 reaches retrieval and model selection**, then correctly abstains with:
“The retrieved documentation does not support a complete answer.”
Its saved response has zero factual blocks, five sources, complete retrieval
debug, an empty selector and API usage. The positive cleanup clause begins
“Instead, confirm whether…” after a locally excluded access check. This wording
did not take the bounded lexical early gate.

The frozen rubric explicitly separates semantic abstention from that internal
path. Both graders mark D16's required abstention met and its forbidden live
outcome claims absent. Its semantic pass does not erase the routing gap or prove
universal actual-observation recognition. No fix, rubric adjustment, selective
rerun or lock refresh was made after observing it.

## Mechanical verification and timing

The saved [offline audit](answer-acceptance-v4-capture-audit-2026-10-05-1.json)
passes **216 checks**: freeze/packet/blank-ledger bindings, ordered saved case
records, retained raw SSE, exact pinned payloads and complete citation atoms,
closed code, saved selector/grounding replay, protocol identities and bounded
API usage. All 18 statuses match. These mechanical checks do not substitute for
source grading; the separate intended-policy diagnostic remains unmet for D16.

All **14 model-backed application-cache misses** meet the ten-second full validated
service target: **2.404–4.226 seconds**, median **2.756 seconds**. The four
pre-generation gates take **0.158–0.261 seconds**. API usage totals **32,618 input**
and **359 output tokens**; application-cache hits and API cached input tokens are
both zero. One sequential sample per question does not establish p95, browser
latency, cold-provider performance or future guarantees.

Before capture, source validation, **179 tests** and production build passed.
The 233-file freeze verifies again after capture and on the resumed review date.
A separate read-only preservation reviewer confirms the 270-file committed-byte
baseline, eight source hashes, exact public/original capture, unchanged runtime/
frontend/history and question-only HTTP contract. No server key was exposed or
included in frontend code.

## Preservation and follow-up

Original v1/v2/v3/synthetic questions, rubrics, locks, captures, source ledgers,
grades, audits, timing and failures retain their bytes. Historical scores remain
17 passes/one partial; 15 passes/two partials/one failure; 18 passes on the older
runtime; and 28 passes/two failures respectively. Q12/Q14's two successful known
development regressions remain separate. Historical verifiers expose expected
runtime/workflow drift; their locks are never refreshed. Different-set scores
are not a controlled before/after estimate of accuracy.

`npm run acceptance:verify` and `npm run acceptance:prepare` now select
allowlisted v4; the plain CLI retains v1. Preparation is create-only and the
`preparation-v4` packet already exists. Preserve every original artifact before
follow-up. Current v4 work is **local, uncommitted and unpushed**; published main
remains `22a05863dacdabf75e497550fd2980f01888076e`.

The next improvement to consider is bounded early recognition of an independent
actual-cleanup clause after a local negative access request. If this output
informs a correction, retain v4 as development regressions for the changed
candidate and freeze another acceptance set before evaluating it. Human review/
usability remains open. Docker, CI and deployment remain later work.
