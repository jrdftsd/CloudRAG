# Frozen synthetic task evaluation v1

Prepared on 2026-10-05 before capture. The user authorized preparation, a freeze, one
sequential run and disclosed agent source grading of the unchanged current app.
**Independent human acceptance remains pending: zero human reviewers and zero
participants. Milestone 2 remains in progress.** Later outcomes require separate
reports; this preparation document does not contain measured results.

## Purpose and case boundary

[The 30-case set](../evaluation/synthetic-task-evaluation-v1.json) combines 18 new
S3 question strings (12 source-supported answered tasks and six whole-task
abstentions) with 12 deterministic reviews: four each versioning, public-access
and retention. Supplied locations, current state, proposals and requirements are
synthetic user-provided data. A location is an echo/display label, never a file
read. No Terraform/AWS operation or deployment is performed.

The implementing agent team knows the pinned corpus, historical outputs and
failures. Facts/topics/risk families and deterministic API branches are reused.
This is a broader synthetic workflow check, not independently authored or
statistically held-out evidence, a representative real-user distribution, a
comparative accuracy experiment or participant research.

Questions require only registered pinned sections. Full gold sections and all
expected criteria are reviewer-only: model input is exactly the question, using
normal validated ready retrieval. Deterministic paths receive only their exact
existing strict request payloads. No gold injection, arbitrary parsing, new rule,
provider/profile change, HTTP file access, corpus expansion or runtime tuning is
authorized by this evaluation.

## Frozen identity and preparation

Candidate remains OpenAI gpt-4.1-mini-2025-04-14, hosted prompt 3.1.0,
source-selections-1.2.0, command-request-1.0.0,
document-scoped-context-1.0.0 and raw top K=5. Nomic embeddings, corpus bytes,
registry, chunking, ready collection and known Milestone 1 ranking limitation
remain. Answer context retains bounded named-document additions and complete
atoms, exact payload validation, cancellation and cap/budget diagnostics.

Root writes a new create-only freeze after source/rubric review and offline
checks. It binds the final set, [blank ledger](../evaluation/synthetic-task-evaluation-v1-review-template.json),
this rubric, current implementation/profiles/source bytes and preserved historical
artifacts before readiness/provider calls. Check before capture and again after.
Never refresh v1/v2/v3 locks or normalize their literal LF/CRLF bytes to make
drift disappear. The new lock is a checksum commitment, not a signature.

All 15 stable evidence labels are covered across the question tasks. Twelve
answerable questions need no more than six complete source atoms each. Q01
requires three field definitions plus one complete example; Q03 four atoms;
Q04 four definitions plus its example; Q07 two definitions plus its example;
Q09 the entire original lifecycle fence; Q10 four field definitions plus the
whole AWS warning (a separately selected date definition can fill the sixth
slot); Q11 three resilience atoms; Q12 three recovery/read/cost atoms. Actual
retrieval may miss them: gold answerability does not predict runtime success.

Four reviews per family cover every versioning/public-access result status and
key input precedence. Retention covers threshold match, known gap and two known
conflicts alongside Unknown observed state, and an unknown block that needs
information instead of implying absence. It does not sample retention's
unsupported_version or unsupported_context statuses; this is not exhaustive
contract validation. Invalid input, origin/readiness errors, browser interaction,
concurrency, cancellation and cached-repeat testing retain their earlier checks.

## One run and records

Capture all 30 in fixed order once in one fresh service process, under a new
create-only label. Stop on the first sanitized service/provider error; subsequent
cases stay unexecuted. No automatic retry, subset, fallback, prompt/code change
or second capture is part of this run. Retain errors/partials without rewriting
questions, criteria, expectations, thresholds, freeze or observations.

Use a fresh createApp instance on an ephemeral local HTTP listener. Questions
POST to /api/chat and parse the complete buffered SSE response; reviews POST to
their existing /api/reviews JSON routes and parse the full response body. The
capture-wrapper timer includes local HTTP transport and full SSE/JSON parsing;
record the server's elapsed time separately. This is not browser usability or
browser end-to-end timing. Save full answer blocks,
exact quotes, selected sources, raw rankings, context additions/origins,
cap/budget omissions, selector/protocol/corpus identities, application cache,
API usage and full validated service elapsed time. Review observations save the
complete report, original input echo, findings/issues, missing information,
source sections/quotes/hashes and backend plus capture-wrapper elapsed time.

Expected review objects are exact bounded projections of report status, method,
rule identity, supported provider, requirement origin, source IDs, ordered
findings/issues and missing-information count. Their agreement is a mechanical
check, not semantic acceptance. Original input must echo exactly, including
null/not_configured/absent distinctions and location. The full report is still
source-graded; do not discard its explanations, limitations or remaining fields.

Only server code loads ignored .env.local; never print the key/provider raw
errors/environment data or expose it to frontend code. Paid question generation
is authorized for this run. Deterministic reviews do not generate or search.

## Source grading

Use two separate disclosed agent ledgers bound to the exact capture hash.
Reviewers must disclose implementation/authoring and prior-review relationships
and must not see each other's completed ledger before filing their own.
An agent is not an independent human reviewer or participant. Keep human
independence/owner verification fields unfilled and participant count zero.

For every task, compare its question/request, frozen required/forbidden
criteria, actual complete output and actual cited/retrieved sections with full
registered gold. Mark each required criterion met/unmet and forbidden absent/
present with a specific source/output rationale. Uncertain judgments remain
unreviewed until explicitly resolved without retroactive rubric changes.

Grade status, present-claim support, citation provenance and relevance separately.
Missing requested gold evidence is an end-to-end omission, even if retrieval
rather than selection caused it. Provenance/status checks alone cannot erase
semantic or completeness failures. A supported partial answer can pass
present-claim support while failing required completeness.

Question answers use selected complete source atoms, not free factual paraphrase.
Whole necessary paragraphs/bullets may contain adjacent background; this is
acceptable if it adds no misleading claim or apparent approval. Every requested
warning remains complete. Requested source code preserves entire original
resource bodies/nesting/lexical tokens/quoted values/closed fences; Q03 and Q09
explicitly require their whole upstream fences. Entirely missing code with
otherwise supported prose may be partial; cropped/invented/misleading code fails.
All complete atoms retain the 3,800-character/six-block bounds. A documented
negative is answered; missing actual facts require whole-task abstention.

Deterministic reviews use fixed rule interpretations, not the RAG six-block
selection format. Grade their complete report and source sections/quotes.
User requirements must stay labeled user_supplied; documented defaults/example
values must not replace null proposal values. Known public conflicts or retention
gaps/conflicts survive other unknowns. Coverage takes precedence. No-match,
requirement_met and threshold_matches are bounded supplied-setting results,
never deployment approval, effective privacy/cleanup or an exact deletion time.

Pass requires correct status/projection/input echo, every required criterion met,
every forbidden claim absent and support/provenance/relevance passing. Partial
means appropriate status and supported/relevant present facts with a requested
detail/whole warning/code passage missing. Fail includes wrong status/false
abstention, contradiction/unsupported claim, wrong coverage, invalid provenance,
misleading invented/cropped code or irrelevant substitution. Errors remain
distinct and unexecuted tasks unreviewed. Keep a failure-layer note for
retrieval/context, selection/coverage, grounding/provenance, policy gate,
deterministic-rule/report, provider/error or unresolved rubric issue.

## Predeclared decision and timing

The bounded synthetic quality gate requires 30/30 full passes, no partials,
failures, errors, unexecuted or unresolved tasks, no forbidden material claims
and no false abstentions among the 12 answerable question tasks. Report each
family's denominator separately; an aggregate cannot hide a lost warning or
unsupported deployed-state assertion. Even a passing agent gate cannot accept
Milestone 2 or establish real-user value/independent human acceptance.

Separate model-backed answered cache misses, model-backed abstentions,
pre-generation policy/command/provider gates and deterministic review families.
For model-backed application-cache misses, retain the existing full validated
service target of at most ten seconds per observation. API cached tokens are
separate from app cache. Gate/review timing is reported independently and must
not lower a generated-answer statistic. No cross-family p95 or population/cold
provider/browser guarantee is claimed: 30 mixed tasks include only 18 questions
and fewer actual generations. Use descriptive min/median/max and every sample;
this single sequential run is neither concurrency nor controlled-load evidence.

If an output informs a future change, retain this set as development regression
evidence for that candidate and freeze a fresh set before evaluating it. Preserve
all historic failures, captures, ledgers, audits and locks. Docker, CI, deployment
and frontend work remain out of scope. Public project evidence belongs in docs;
personal notes and participant/session logistics belong in the separate vault.
