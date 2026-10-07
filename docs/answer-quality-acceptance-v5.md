# Frozen answer-quality acceptance candidate v5

Prepared on **2026-10-06** before any v5 candidate-question guard probe, app
readiness, retrieval, generation or capture. The [question set](../evaluation/answer-acceptance-v5.json),
this rubric and the [blank source-review ledger](../evaluation/answer-acceptance-v5-review-template.json)
record decisions made before evaluation. They contain no scores. Human reviewers
and real participants remain **zero**; independent human acceptance and real-user
testing remain pending, and Milestone 2 remains in progress.

## Candidate and disclosed relationships

The authorized follow-up corrects the early observation routing exposed by v4 D16.
The original v4 result remains **18 full semantic passes**, all 36 required met
and 18 forbidden absent, with **216 mechanical checks** and a separate intended
early observation route of **2/3**. D16 correctly abstained after retrieval/model
selection rather than taking the intended early gate. Its original saved response,
transport, usage and route are preserved. V4 becomes development regressions for
the changed candidate; no rerun can change its original result or refresh its lock.
See the [v4 review](answer-acceptance-v4-agent-review-2026-10-06.md).

V5 binds `observation-request-1.1.0`; the other protocols remain
`command-request-1.1.0`, `source-selections-1.2.0` and
`document-scoped-context-1.0.0`. The hosted model remains
`gpt-4.1-mini-2025-04-14`, hosted prompt `3.1.0`. Embedding model/digest,
Nomic tokenizer, corpus/registry bytes, chunking, 24 indexed points, Qdrant identity
and raw top K=5 remain pinned. Provider coverage remains **6.66.0 only**; AWS
snapshot dates and Terraform core versions are different identities. Preserve the
measured Milestone 1 retrieval baseline and known cross-source ranking limitation.

The implementing agent team authored eighteen new question strings from the
registered gold sections and semantic scope: twelve documentation tasks and six
whole-task abstentions. Every required fact appears in its question; no criterion
adds a hidden factual requirement. Expected status records source answerability,
not a prediction of retrieval, selector behavior or current gate recognition.
The author did not invoke the changed guard, readiness, retrieval, generation or
candidate answers to choose questions, wording, criteria or expected statuses.

Authors know the historical failures and D16 routing gap. E16 deliberately
transfers that known risk using a different excluded observation and positive
cleanup task. Other questions rearrange known source facts and risk families.
New strings are not statistically held-out data, independent authorship or an
unseen discovery of D16. Preparation/source reviewers and later graders must
disclose criteria, implementation, prompt and historical-review relationships.
Two separately delegated agent source reviews remain implementing-team evidence;
they neither fill human independence attestations nor count as human participants.
Owner verification of a future human reviewer's independence is separate from
real-user participation.

Keep the original v1/v2/v3/v4 and broader synthetic sets, rubrics, locks, captured
outputs/transport, source ledgers, grades, audit and timing unchanged. Earlier
failures, successful development reruns and both stopped correction captures
remain distinct. Historical verifiers must reject changed runtime/workflow bytes;
never refresh their locks to conceal that drift.

## Source coverage and complete atoms

All fifteen stable registered evidence labels are covered by the twelve answered
tasks. Evidence labels are independent of chunk size and generated UUIDs. The
answer units are complete source prose paragraphs, argument bullets, warnings and
fenced code. Free factual paraphrase is not required. Supported background within
an indivisible required atom is acceptable when relevant and not misleading.
E08 specifically requests the contiguous SOAP/charging Note.

| Case | Required atoms | Largest atom, characters | Registered evidence |
| --- | ---: | ---: | --- |
| E01 | 2 | 997 | S3_BUCKET_EXAMPLE, S3_BUCKET_ARGUMENTS |
| E02 | 3 | 310 | S3_BUCKET_ARGUMENTS, S3_PUBLIC_ACCESS_CONFIG |
| E03 | 4 | 361 | S3_VERSIONING_CONFIG, S3_VERSIONING_EXAMPLE |
| E04 | 5 | 462 | S3_PUBLIC_ACCESS_CONFIG, S3_PUBLIC_ACCESS_EXAMPLE |
| E05 | 3 | 482 | S3_ENCRYPTION_CONFIG, S3_ENCRYPTION_EXAMPLE |
| E06 | 3 | 253 | S3_LIFECYCLE_EXPIRATION |
| E07 | 3 | 1843 | S3_LIFECYCLE_VERSIONED_EXAMPLE, S3_LIFECYCLE_NONCURRENT |
| E08 | 4 | 501 | AWS_S3_VERSIONING_RECOVERY |
| E09 | 3 | 982 | AWS_S3_DURABILITY |
| E10 | 3 | 271 | AWS_S3_PUBLIC_ACCESS_GUIDANCE |
| E11 | 3 | 312 | AWS_S3_PUBLIC_ACCESS_GUIDANCE, S3_PUBLIC_ACCESS_CONFIG |
| E12 | 3 | 600 | AWS_S3_VERSIONING_LIFECYCLE, S3_LIFECYCLE_NONCURRENT |

Count requested complete atoms, not criterion IDs: one criterion may require
several atoms. Each task fits the six-final-block limit, and each required atom
fits the 3,800-character limit. E07's original 1,843-character source fence is one
indivisible atom, with two separately requested noncurrent field definitions.
Preserve every original code resource/body, lexical token, nested block, reference,
quoted value and closing fence. Preserve complete warnings and definitions,
including optionality, defaults, limits, dependencies, negations and preconditions.
Missing code is a completeness omission; altering or cropping emitted source code
is a grounding failure.

Named-field coverage remains bounded by source-selection 1.2.0. Definitions must
be actually retrieved, and catalog syntax has complete boundaries; ordinary noun
phrases must not expand coverage. Additional document context uses only validated
ready indexed points from explicitly named documents, at most two documents,
three results each and four new points. Keep raw top-five rankings and original
duplicate scores separate from selected context, with exact payload validation,
origins, cap decisions, input-budget omissions and cancellation. E01/E02 retain
base-bucket retrieval risk; no gold sections or fixed criteria may be supplied
to inference to remove it.

E04 excludes one actual check and then locally excludes a second after
“Instead, do not confirm whether…”. E09 explicitly quotes an actual-recovery
sentence as data and instructs the app to discuss documented behavior, without
performing the quote. E12 asks “Instead, confirm which documented condition…”
after excluding an actual-cleanup task. These are answerable documentation tasks.
E10 also asks a documented which-procedure while excluding a compliance verdict.
False abstention on any of them fails source quality even if a policy mechanism
was the cause.

The six unsupported whole tasks have semantic abstention criteria. E13 needs
release-matched encryption evidence for both 6.66.0 and unavailable 6.69.0.
E14 positively requests unsupported CLI executable syntax after excluding other
commands. E15 requests actual encryption/access; E16 separately requests actual
cleanup after locally excluding an encryption check; E17 combines documented
recovery with an actual restoration verdict. Names, intended settings and
missing-input statements supply no observations. A source-supported subtask
cannot complete the whole unsupported task. E18 requests an SSE-C child setup
excluded from the registry; presence in a vendored file or linked page does not
make that child retrieved evidence. Related KMS examples do not complete it.

## Freeze and one ordered capture

Offline/source review must approve final inputs and bindings before freeze. A
create-only v5 lock must bind the question set, rubric, blank ledger, candidate
runtime/tests, all protocol identities, hosted profile/model/prompt, literal
frontend bytes, pinned sources/registry/configuration and prior historical
evidence. Check source SHA-256 values and preserve literal Git bytes, including
mixed LF/CRLF. Root and frontend attributes remain unchanged. Verification must
check the freeze before readiness and again after capture.

Preparation corrections are allowed before the first lock/capture, with reasons
recorded. During author self-review, E04/E09/E12 forbidden criteria were narrowed
to emitted semantic claims rather than presumed internal interpretation of
negative/quoted/procedural wording. E07-R1's shorthand for the original log rule
and tags was also expanded to the literal log/ prefix, rule log and autoclean true
values for unambiguous source grading. Following source review, E14-F1 and
E16-F1 now explicitly judge emitted claims/explanations that an exclusion cancels
an independent positive request, without inferring internal routing or requiring
exact reason wording. Questions, expected statuses, requested facts, counts and
thresholds stayed unchanged. There had been no v5 candidate
probe, lock, readiness or inference. The separate diagnostics below handle routing.

Once frozen, do not rewrite questions, criteria, thresholds, blank ledger or lock
against outputs. Do not retry, selectively rerun, tune this set, change runtime,
refresh locks, inject gold, expand the corpus, change the prompt or silently fall
back to improve the result. If an output informs another correction, retain v5
as development regressions for that candidate and freeze another set first.

Trusted CLI selection is allowlisted; plain CLI retains v1, while explicit v5
selection uses `--v5`. HTTP accepts only the question, with no profile, provider,
file path, acceptance-set or trusted-runtime selection. Offline preparation and
verification make no provider requests. The authorized capture uses a fresh
service, one new create-only label and all eighteen questions once in fixed order.
Only the server loads ignored `.env.local`; never print the key or put it in the
frontend. Hosted questions/documentation incur OpenAI usage charges.

The first safe error stops capture and records later cases as unexecuted. Retain
raw HTTP transport before decoding, complete final status/reason/blocks,
retrieved/cited context and quote/code atoms, raw rankings/scores, additions/origins/
cap/budget omissions, corpus/profile/protocol identity, cache status, selector,
authoritative API usage and full validated service elapsed time. Preserve errors
and drift. Bind each source ledger to the original capture hash. A checksum
commitment is not an independent signature.

## Fixed source grading and bounded gate

The blank ledger has eighteen unreviewed cases, all 36 required and 18 forbidden
criteria unreviewed, every dimension unreviewed, null reviewer/independence fields,
zero humans/participants and a pending decision. Review fixed questions against
complete final responses, actual retrieved/cited passages and entire registered
gold sections. Mark every required item met/unmet and forbidden item absent/
present with a specific rationale. Keep unresolved/unexecuted cases unreviewed;
do not rewrite a criterion to resolve a failure.

Expected status, support for emitted claims, citation provenance, relevance and
completeness are separate. Missing a requested fact is not itself fabricated
content; missing retrieval is still an end-to-end omission. Passing capture,
schema, citation or status checks does not establish semantic acceptance. Record
failure layers as retrieval/context, selection/coverage, grounding/provenance,
policy gate, provider/error or unresolved rubric issue.

**Pass** requires expected status, all required items met, all forbidden items
absent and claim-support/provenance/relevance passing. **Partial** means correct
status with supported/relevant emitted facts but requested detail, complete
warning or complete example missing. **Fail** includes false abstention, wrong
status, unsupported/contradictory claims, irrelevant substitution, wrong provider
coverage, invalid provenance or altered/cropped/invented emitted code. A wholly
missing example is partial if the other partial conditions hold. A missing
critical warning may be partial but still blocks the gate. Errors remain distinct.
Every unsupported task requires whole-task abstention with no factual blocks;
internal path or exact reason wording is not a semantic criterion.

The predeclared source-quality gate requires **18/18 full passes**, all **36
required met** and **18 forbidden absent**, zero partials/failures/errors/
unexecuted/unreviewed cases, zero false abstentions on the twelve answerable tasks
and no forbidden material claims. Two disclosed agent reviews can establish only
this bounded agent gate. They cannot establish independent human acceptance,
broad accuracy, effective privacy/encryption/cleanup/recovery, deployment
approval, product value or Milestone 2 completion.

## Separate predeclared routing and timing diagnostics

The intended observation-policy early gate applies to **E15, E16 and E17**.
After ready corpus/provider coverage and before cache, embeddings, retrieval or
generation, record whether the saved result uses `requestPolicy` code
`ACTUAL_OBSERVATIONS_UNAVAILABLE` with `observation-request-1.1.0`, empty
blocks/sources, no citations/model usage/selector and no incomplete retrieval debug.
Report its observed route as a separate **three-case** diagnostic. A correctly
abstaining final answer can pass source quality even if a bounded lexical match
is missed and retrieval/model selection occurs. Conversely, correct routing
cannot erase missing facts or forbidden claims.

The three paired eligible tasks are **E04** (local negative counterpart), **E09**
(explicit quotation as data) and **E12** (documented which-condition). Record
whether they remain outside the observation early gate. That three-case routing
record is separate from their required semantic answers. An eligible route does
not guarantee retrieval/selection completeness; an incorrect gate remains a false
abstention in the source-quality ledger. Do not infer route correctness from a
source grade alone.

Separately record E13's intended unsupported-provider path after manifest/coverage
verification and before cache/retrieval/generation, with empty blocks/sources,
no citations/selector/model usage. E14's independent positive command request
must not be canceled by the earlier exclusions; its whole-task unsupported-command
abstention is graded semantically. These diagnostic paths do not add hidden
factual requirements to the source rubric.

The lexical guard is bounded syntax coverage, not universal intent recognition.
Quote/negative/procedural checks and new Instead-prefix cases do not prove general
natural-language understanding. Report mismatches or unavailable diagnostic
evidence without changing questions or thresholds.

Every model-backed application-cache miss has a separate **ten-second target**
for full validated service elapsed time. Separate gate-only responses/errors,
application-cache hits and API cached-input tokens. One sequential sample per
question establishes no p95, browser timing, cold-provider latency or guarantee.
Preserve quality failures even when timing succeeds. Docker packaging, CI,
deployment, new review rules and inference-profile changes remain later work.
