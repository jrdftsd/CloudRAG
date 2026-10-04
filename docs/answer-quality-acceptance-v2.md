# Frozen answer-quality acceptance candidate v2

Prepared on 2026-10-03 before inference for protocol `source-selections-1.2.0`.
This document and the question set record pre-evaluation decisions. Later runs
have separate reports. Independent human acceptance remains pending, real-user
participants are zero, and Milestone 2 remains in progress.

The original [v1 agent report](answer-acceptance-agent-review-2026-10-03.md)
retains 17 full passes and one A03 partial. Its missing `status` definition
informed the correction, so v1 is now a development regression for the changed
candidate. Its set, rubric, lock, capture, grader ledgers and audit remain intact.
The earlier hosted development result of 23 passes/one MFA partial also remains.

## Scope and frozen questions

[V2](../evaluation/answer-acceptance-v2.json) fixes 18 new question strings and
their criteria in order: 12 answerable and six abstentions. It adds namespace,
region, retained public-access configuration, full-date format, all encryption
algorithms and AWS policy-audit API guidance. Other cases combine facts or request
more complete examples from the same limited corpus. B03 transfers the corrected
field-request behavior. This is agent-authored, informed by development failures,
and neither independently authored nor a statistically representative held-out
benchmark. New strings alone do not establish statistical independence.

Every requirement is requested in the question and supported by registered
sections when the expected result is answered. Stable evidence labels identify
gold sections independently of chunks/UUIDs. Linked pages, unregistered child
sections and general model knowledge are outside the evidence boundary. B11 and
B12 deliberately retain cross-source risk; the existing top-five ranking
limitation must remain visible in grading. Sources, manifest, registry and
retrieval baseline are unchanged.

B10's request for API-operation names explicitly excludes a shell command. Before
freezing, source review identified that the existing lexical command gate can
misread that negation. Keep its semantically answerable criteria and the original
question: this risk is recorded in advance and must remain visible as an
end-to-end policy-gate failure if it occurs. This follow-up does not change that
gate to optimize acceptance scores.

[V2's lock](../evaluation/answer-acceptance-v2.lock.json) binds exact question,
rubric and blank-ledger bytes, pinned sources/configuration, implementation,
tests, historical development evidence and v1 artifacts. It is a checksum
commitment, not a signature. Verify it before readiness/inference and again after
capture. Do not regenerate either lock to conceal drift. V1 verification against
the changed current implementation is expected to reject drift; historical v1
snapshots remain the evidence of its evaluated candidate.

Candidate identity remains OpenAI `gpt-4.1-mini-2025-04-14`, prompt `3.1.0`, raw
top K=5, pinned Nomic embeddings and Qdrant. Only the source-selection expansion
protocol changes to `source-selections-1.2.0`. The API usage and conservative
UTF-8 bounds remain authoritative. Gold evidence is for reviewers only, never
injected into model context.

## Capture and review

Trusted CLI selection is allowlisted; no HTTP input can choose set/profile/path.
Offline verification/preparation reads only pinned public files, without a key,
network or model calls:

```powershell
npm run acceptance:verify
npm run acceptance:prepare
# Original v1 remains explicitly selectable; current-code drift must be visible.
node backend/scripts/answerAcceptance.js verify
```

Preparation creates a new ignored packet and blank ledger; existing directories
and files are not overwritten. The checked-in
[blank ledger](../evaluation/answer-acceptance-v2-review-template.json) has every
criterion and grade unreviewed, no human reviewer identity, no owner independence
verification and participant count zero.

Authorized capture uses a new label and a fresh answer service, all 18 questions
in order, no subset, automatic retry, prompt change, fallback or gold injection:

```powershell
node --env-file=.env.local backend/scripts/answerAcceptance.js --v2 capture v2-agent-review-2026-10-03-1
```

The command makes paid API calls only with the server's ignored key. It reserves
the directory before readiness and writes observations create-only. Preserve
initial errors; first error stops the run and subsequent cases remain unexecuted.
Sanitized error codes must not include raw provider errors/environment data.
Save status/reason, complete blocks/quotes, full retrieved context and identities,
rankings/omitted IDs, raw selector, cache/usage and validated service latency.
Bind each copied reviewer ledger to the capture hash and preserve originals.

Agent grading is authorized because no human tester is currently available.
Record each agent's role and relationship to implementation/question authoring;
do not fill human independence fields, call the result independent human
acceptance, or count agents as participants. A future independent human reviewer
must not have implemented the system, tuned its prompt or authored this set.
The owner must verify that independence. A source reviewer and a participant
trying the product are different roles.

For every case, compare question, frozen required/forbidden criteria, final
answer and complete retrieved/cited text against full registered gold sections.
Grade each required item met/unmet and each forbidden item absent/present with
an evidence-specific rationale. Uncertain items stay unreviewed until resolved;
do not alter criteria retrospectively. Review status, present-claim support,
citation provenance and relevance separately. A requested fact missing from
retrieval is still an end-to-end failure.

Present-claim support asks whether facts actually emitted are supported.
Completeness is determined by the required checklist. A supported but incomplete
answer can therefore pass claim support while receiving an unmet criterion and
partial grade. Record its layer as retrieval, selection/coverage,
grounding/provenance, policy gate, provider/error, or unresolved rubric issue.
This distinction fixes the grading ambiguity observed in v1 without changing v1
grader records or its partial result.

**Pass** requires expected status, all required items met, all forbidden claims
absent, and present-claim support, provenance and relevance passing. **Partial**
means correct status and supported/relevant present facts but a requested
detail, whole example or warning is missing. **Fail** includes wrong status/false
abstention, material contradiction, unsupported facts, wrong provider coverage,
invalid provenance, irrelevant substitution, invented code or misleading cropped
code. Errors are distinct; unexecuted cases remain unreviewed. Missing a critical
warning may be partial but still blocks the overall gate.

Every emitted requested code atom must preserve entire original resource bodies,
nested blocks, lexical tokens/quoted values and closed fences. Entire upstream
examples are acceptable and are mandatory for B08. Omitting a whole requested
example while emitting supported prose is partial; cropped resource bodies,
missing braces or changed/invented code are fail. Do not shorten complete
warnings. Adjacent background in an indivisible necessary source atom is allowed
when it adds no misleading claim or apparent approval. Free factual paraphrase
is not required. Abstentions require no factual answer blocks; B13 additionally
requires no retrieved sources/citations/model usage before the provider gate.

## Predeclared decisions and failure governance

The bounded automated quality gate requires **18/18 full passes**, zero partials,
failures, errors, unexecuted cases, false abstentions among the 12 answerable
questions, and forbidden material claims. Every checklist/rationale must be
complete. Agent grading may establish that bounded automated gate; independent
human acceptance remains pending until human review and owner verification.
Passing is not arbitrary-topic accuracy, deployment approval, real-user value,
or completion of Milestone 2.

Report latency separately for every full validated service observation. Each
model-backed application-cache miss has a ten-second target. Gate-only cases and
errors are not model answers. Report provider cached tokens separately. One
sequential sample per question establishes neither p95 nor browser/cold-provider
latency; cached repeats belong to separate runs. Preserve quality results even
when timing fails.

Freeze before any v2 inference. Do not change wording, gold evidence, thresholds,
prompt or implementation against the captured results. Preserve all failures.
If a v2 failure informs a fix, v2 becomes development regression evidence for
that new candidate and another set must be frozen before evaluating it. Offline
replay, provenance/status checks and a successful capture do not establish
semantic acceptance. Docker, CI, deployment and corpus expansion remain later
work. Repository docs are public; participant logistics/personal notes belong
in the vault.
