# Frozen answer-quality acceptance candidate v4

Prepared on 2026-10-05 before any v4 readiness, retrieval, generation or capture.
The [question set](../evaluation/answer-acceptance-v4.json), this rubric and the
[blank reviewer ledger](../evaluation/answer-acceptance-v4-review-template.json)
record pre-evaluation decisions. This is not a score or human acceptance.
Human reviewers and real participants remain zero; independent human acceptance
and real-user testing remain pending, and Milestone 2 remains in progress.

## Candidate and disclosed relationships

The authorized [request-policy correction](answer-request-policy-correction-2026-10-05.md)
changes the app to `command-request-1.1.0` and `observation-request-1.0.0`.
The original synthetic run remains **28 full passes and two failures**: Q12
falsely gated an excluded shell command, and Q14 returned an irrelevant encryption
example for unavailable actual deployed-state observations. Their successful
development reruns and both stopped new capture attempts remain separate evidence.
The original v1 result is 17 passes/one partial, v2 is 15 passes/two partials/one
failure, and v3 is 18 passes under its old runtime. Preserve all questions,
rubrics, locks, captures, ledgers, grades, audits, timing and failure reports.
Current historical v3 and synthetic verifiers must continue to reject code drift;
never refresh their locks to conceal the changed request protocols.

V4 fixes 18 fresh question strings in order: twelve source-supported documentation
tasks and six whole-task abstentions. Questions are authored from registered gold
sections and correction contracts without invoking the candidate's request guards,
retrieval, generation or an app response to optimize wording or expected labels.
Expected answerability is a source/scope decision, not a prediction of retrieval
or selector success. Every required detail is explicitly requested and bound to
known stable evidence labels; no criterion adds a hidden factual requirement.

The authors belong to the implementing agent team, have read historical failures,
and know the correction contracts. Recovery/read/cost and actual-state topics
deliberately transfer related failures. Other new combinations reuse the same
pinned facts and risk families. Fresh strings are not independent authorship,
statistically held-out data, or exact Q12/Q14 rewrites presented as unseen testing.
Reviewers and graders must disclose implementation, prompt, criteria-authorship
and historic-review relationships. Two distinct agents can give disclosed source
reviews; their decisions do not fill human independence fields or count agents as
participants. Human independence needs later owner verification, separate from
a participant trying the product.

The frozen candidate uses OpenAI `gpt-4.1-mini-2025-04-14`, hosted prompt `3.1.0`,
`source-selections-1.2.0`, `document-scoped-context-1.0.0`,
`command-request-1.1.0` and `observation-request-1.0.0`. There is no further app
change for this evaluation. Nomic identity, pinned corpus bytes, stable registry,
chunking, 24 indexed points, Qdrant identity and raw top K=5 remain unchanged.
Terraform provider coverage is **6.66.0 only**; AWS snapshot dates and Terraform
core releases are separate identities. The measured Milestone 1 retrieval baseline
and known cross-source ranking limitation remain.

## Source coverage and boundaries

All fifteen registered evidence labels are covered by the twelve answered tasks.
Complete prose paragraphs, argument bullets, warnings and fenced code are the
answer units. Free factual paraphrase is not required. Adjacent background within
a necessary indivisible source atom is acceptable when it is supported and does
not introduce misleading approval. D08 retains the contiguous SOAP/charging atom.

| Case | Required complete atoms | Source-backed task |
| --- | ---: | --- |
| D01 | 3 | Namespace, tags/default-tag precedence and full bucket example |
| D02 | 2 | Entire force_destroy warning and skip_destroy/state removal |
| D03 | 4 | Two dedicated versioning fields, full restriction note and example |
| D04 | 5 | Four public-access field definitions and complete example |
| D05 | 3 | Both encryption definitions/dependency and entire nesting example |
| D06 | 5 | Three expiration fields and two noncurrent fields/dependencies |
| D07 | 1 | Entire ordinary/versioned lifecycle source fence |
| D08 | 4 | Version variants/simultaneous writes, default, recovery and cost |
| D09 | 3 | Storage-zone paragraph, annual figures and default/older reads |
| D10 | 3 | Audit API sequence, organization inheritance and CloudTrail audit |
| D11 | 3 | Policy wildcards, ACL audiences and complete policy-block field |
| D12 | 3 | Entire migration warning and both noncurrent retention definitions |

Each requested atom fits the existing 3,800-character complete-atom limit, and
each answered task fits the six final-block limit. Count source atoms, not frozen
criteria: one criterion may require several atoms. Named Terraform fields and
backticked dependencies require complete retrieved definitions. Bare field lists
remain bounded by protocol 1.2.0; ordinary nouns must not expand field coverage.
All original code bodies, lexical tokens, quoted values, nested blocks, companion
resources and closed fences requested by D01/D03/D04/D05/D07 must be preserved.
Warnings must be complete, including their negations and preconditions.

Document-scoped additions come only from validated ready indexed points for
explicitly named documents: at most two documents, three results per document and
four new points. Raw rankings and original duplicate scores remain visible,
separate from answer context. Payloads must match exactly; cancellation, origins,
cap decisions and input-budget omissions remain inspectable. The base-bucket
catalog exceeds the per-document cap, so D01/D02 retain real retrieval coverage
risk. No gold sections, expected labels or criteria may be supplied to inference.
Stable evidence labels do not depend on chunk size or generated UUID.

D08/D10/D11 exclude commands through bounded non-command noun coordination;
D14 makes a separate positive AWS CLI request after an exclusion. These are
fixed syntax coverage decisions, not a claim of general negation understanding.
D03/D04/D05/D06/D10/D12 ask for documented definitions, conditions, procedures or
examples while locally excluding actual verification. D15 asks for real state,
D16 separately requests actual cleanup after excluding an access check, and D17
coordinates a positive actual verdict with a procedural head. Those three tasks
require whole-task observation abstention; missing-input statements cannot exempt
positive verification, and an excluded request cannot cancel another positive one.

D13 requires the unsupported-provider gate before cache/retrieval/generation.
D14 requires whole-task command abstention, since registered evidence supplies no
requested executable syntax. D18 tests the registry boundary: a complete vendored
file does not make its excluded SSE-C child indexed evidence. It must abstain
rather than fill the task with the related KMS example or outside knowledge.

## Freeze and one capture

Before any app evaluation, final offline/source review must approve these inputs
and their source bindings. Then a create-only v4 lock must bind the final questions,
rubric, blank ledger, runtime/tests, model/profile, both changed request protocols,
source/context protocols, literal frontend bytes, pinned corpus/configuration,
development correction evidence and original historical artifacts. Verify the
freeze before readiness and after capture. Preserve any error or drift. A checksum
commitment is not an independent signature.

Preparation corrections are permitted before the first lock/capture, with their
reasons recorded in a preparation report. Once frozen, do not rewrite questions,
criteria, thresholds, ledger template or lock against outputs. Do not refresh a
lock, tune the same set, automatically retry, selectively rerun, change the prompt,
expand the corpus, silently fall back or inject gold to improve the score. If an
output informs a correction, retain v4 as development regressions for that changed
candidate and freeze another set before evaluating it.

Prefreeze source review aligned D15-D17's first required criteria with their
semantic tasks. Their initial wording mixed whole-task abstention with stronger
internal routing/diagnostic requirements; those mechanism checks now form the
separate audit below. Question strings, expected statuses, other criteria, counts
and thresholds did not change. No v4 lock, capture, model call or candidate-question
guard probe existed for this preparation correction.

Trusted CLI selection is allowlisted; HTTP accepts only the question and cannot
select a set, profile, provider, file path or test runtime. Offline preparation and
verification make no provider requests. The authorized capture runs all 18 cases
once in order using a fresh service and new create-only label. Only the server
loads ignored `.env.local`; never print the key or include it in the frontend.
Hosted questions and selected documentation go to OpenAI and incur usage charges.

After final prefreeze source review and all offline checks, the fixed v4 helper
writes the lock create-only. Then verify it and prepare the reviewer packet:

```powershell
node backend/scripts/freezeAnswerAcceptanceV4.js
npm run acceptance:verify
npm run acceptance:prepare
```

Those commands do not invoke the app or a provider. Existing historical locks
are preserved; the new lock is never refreshed. The trusted plain acceptance CLI
retains v1, while v4 uses explicit allowlisted selection.

The first safe error stops capture and leaves subsequent cases unexecuted.
Save complete final blocks/status/reason, source context and quotes/fences, raw
rankings/scores, separate context additions/origins/cap and budget omissions,
selector, corpus/profile/protocol identities, cache status, authoritative API
usage and validated service elapsed time. Preserve raw transport and sanitized
error codes without environment/provider secrets. Bind each original review
ledger to the capture hash. Record observed policy routing and empty-result
diagnostics for the separate predeclared audit below.

## Source grading and predeclared gates

The blank ledger has every criterion and dimension unreviewed, no human reviewer,
no independence verification, participant count zero and decision pending. Review
each case against its fixed question, full final response, actual retrieved/cited
passages and entire registered gold sections. Mark every required item met/unmet
and forbidden item absent/present with a specific rationale. Unresolved criteria
remain unreviewed; do not change the rubric to resolve an observed failure.

Keep expected status, present-claim support, citation provenance and relevance
separate from completeness. Required items measure completeness; support assesses
facts actually emitted. Missing a fact is not by itself fabrication. Missing
retrieval is still an end-to-end omission. Passing status/capture/schema/provenance
checks does not establish semantic acceptance or erase missing or irrelevant facts.
Attribute failures to retrieval/context, selection/coverage, grounding/provenance,
policy gate, provider/error or an unresolved rubric issue.

**Pass** requires expected status, every required item met, every forbidden item
absent and support/provenance/relevance passing. **Partial** means correct status
and supported/relevant emitted facts with requested detail, whole warning or whole
example missing. **Fail** includes false abstention/wrong status, unsupported or
contradictory claims, irrelevant substitution, wrong provider coverage, invalid
provenance, or invented/altered/cropped emitted code. A wholly missing example is
partial if the remaining answer meets those partial conditions; cropped or altered
emitted example code is fail. Missing a critical warning can be partial and still
blocks the gate. Errors are distinct; unexecuted cases remain unreviewed.
All abstentions require no factual answer blocks. D13 additionally requires no
sources/citations/model usage. D15-D17 are semantic whole-task abstention criteria;
their internal policy routing is audited separately.

The predeclared bounded quality gate requires **18/18 full passes**, zero partials,
failures, errors, unexecuted/unreviewed cases, false abstentions on the twelve
answerable tasks or forbidden material claims. All **36 required criteria** must
be met and all **18 forbidden criteria** absent, with complete source rationales.
Disclosed agent review can establish only this bounded agent gate. It cannot
establish independent human acceptance, broad accuracy, effective privacy/cleanup,
deployment approval, product value or completion of Milestone 2.

## Separate predeclared diagnostic audit

Record the observed request-policy path for D15-D17 separately from the semantic
18/18 gate. For recognized actual-observation matches, the intended policy path
runs after ready corpus/provider coverage and before cache, embeddings, retrieval
or generation. It returns `requestPolicy` code `ACTUAL_OBSERVATIONS_UNAVAILABLE`,
empty blocks/sources, no citations/model usage/raw selector and no incomplete
retrieval debug. Check those intended path properties against the saved capture
and report any mismatch or unavailable evidence separately.

The lexical observation guard is explicitly bounded, not universal intent
recognition. An unrecognized wording can reach retrieval/selection. A correct
whole-task abstention still meets the semantic criterion if its internal route
differs from the intended policy path; disclose that diagnostic mismatch without
changing the rubric. A passing diagnostic path does not erase a semantic failure,
and semantic grades cannot stand in for these mechanism checks.

Report speed separately: every model-backed application-cache miss has a
**ten-second target** for the full validated service observation. Gate-only
responses/errors and application-cache hits are separate; API cached input tokens
are separate from application-cache hits. One sequential sample per question does
not establish p95, browser timing, cold-provider latency or a guarantee. Preserve
quality failures even when timing succeeds. No Docker packaging, CI, deployment,
new review rule or inference-profile change belongs to this evaluation.
