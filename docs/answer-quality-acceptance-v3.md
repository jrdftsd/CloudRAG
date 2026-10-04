# Frozen answer-quality acceptance candidate v3

Prepared on 2026-10-04 before any v3 inference. This rubric and the
[question set](../evaluation/answer-acceptance-v3.json) record pre-evaluation
decisions. Later captures and grades require separate reports. Human acceptance
and real-user testing remain pending, with zero humans and zero participants;
Milestone 2 remains in progress.

## Candidate and history

V2's preserved result is 15 full passes, two retrieval partials and one false
command-gate abstention. Those failures informed the authorized command-request
and answer-context corrections, so v2 is now development regression evidence
for this changed candidate. Preserve its questions, rubric, lock, capture,
grader ledgers and audit. V1 similarly retains its 17-pass/one-partial result and
original bytes; neither historic lock may be refreshed to hide code drift.
The earlier hosted 23-pass/one-MFA-partial development report and earlier failures
remain intact. Read the [v2 report](answer-acceptance-v2-agent-review-2026-10-03.md).

V3 has 18 new question strings in fixed order: 12 answerable tasks and six
whole-task abstentions. C01 transfers the dedicated public-access `bucket`
requiredness problem into a region/state task; C02 transfers version-read evidence
into a storage-zone comparison; C03 transfers command negation into an API,
wildcard and ACL-audience audit. Other tasks combine complete field definitions,
warnings, examples, lifecycle distinctions and AWS guidance. This small corpus
and its risk families are reused. Novel strings do not make the set statistically
held out, independently authored or representative of general user questions.

The author implemented the new answer-context helper and its tests, read the
historic failures, and belongs to the implementing agent team. Source reviewers
and graders must disclose their own implementation, prompt, source-criteria and
historic-review relationships. Agent grading is authorized while no human tester
is available, but must not fill human independence fields or count agents as
participants. Future human independence requires owner verification separately
from a participant trying the product.

The candidate uses OpenAI `gpt-4.1-mini-2025-04-14`, hosted prompt `3.1.0`,
`source-selections-1.2.0`, `command-request-1.0.0` and
`document-scoped-context-1.0.0`. Nomic embeddings, pinned source bytes, registry,
chunking, Qdrant identity and raw top K=5 retrieval stay unchanged. Raw ranking
continues to record its known cross-source limitation.

The answer-context helper recognizes complete Terraform resource identifiers
from validated catalog headings and explicit normalized multiword AWS document
topics/titles with AWS/Amazon intent. It queries the same question vector against
the named document and embedding identity, capped at two named documents, three
results per document and four distinct new points. Named document candidates
precede unrelated raw candidates in answer context, while raw rankings and scores
remain separate diagnostics. Existing raw objects win duplicate identities;
additional payloads must match the validated ready corpus exactly. Query scores,
source origins, cap decisions and input-budget omissions remain inspectable.

This is bounded lexical routing and bounded retrieval, not calibrated semantic
interpretation or complete document retrieval. One base-bucket argument section
has seven chunks, exceeding the per-document query cap. C04/C10 deliberately
retain that coverage risk; C12 retains a cross-document warning risk. Existing
input budget, cancellation, complete-atom provenance and six final answer blocks
remain independent constraints. No gold source, frozen expected label or grading
criterion may be injected into inference. All runtime evidence must come from
validated ready Qdrant points under the same collection lock.

## Source criteria before freeze

Every required detail of an answerable case is explicitly requested and supported
by its full registered gold section. A source review must confirm these bindings
before the lock is written. Stable evidence labels identify sections independently
of chunk UUIDs. Linked material and unregistered introductions/children remain
outside the evidence boundary, even when present in the complete vendored file.
C18 explicitly tests that boundary without supplying the missing interval in its
question or checklist. Scope and provider gates apply to a whole task rather than
silently dropping its unsupported portion.

The intended complete-atom requirements fit the current display limits:

| Case | Required complete atoms | Principal source requirement |
| --- | ---: | --- |
| C01 | 3 | Dedicated bucket, region and skip_destroy definitions |
| C02 | 2 | Version-read and storage-zone paragraphs |
| C03 | 3 | API sequence, wildcard policy meanings and ACL audiences |
| C04 | 3 | Namespace, prefix and omitted-name definitions |
| C05 | 3 | Two encryption definitions and whole example |
| C06 | 4 | Two versioning definitions, whole warning and whole example |
| C07 | 5 | Four public-access definitions and whole example |
| C08 | 5 | Three expiration and two noncurrent definitions |
| C09 | 1 | Entire lifecycle code fence |
| C10 | 2 | Entire ACL definition and force_destroy warning |
| C11 | 3 | Recovery, storage/cost and full lifecycle warning |
| C12 | 3 | Annual figures, all AZ-resilient classes and full lifecycle warning |

Each requested complete atom is at most 3,800 characters; all examples and warnings
stay intact. Count the complete source atoms rather than merely number of frozen
criteria: a checklist item may require more than one atom. Adjacent background
inside an indivisible necessary source atom is acceptable when it introduces no
misleading claim or apparent approval. Do not demand free factual paraphrase.
Expected answerability is source-supported, not a prediction that the bounded
retriever or selector will succeed.

## Freeze, capture and grading

The create-only [v3 lock](../evaluation/answer-acceptance-v3.lock.json) must bind
final question/rubric/blank-ledger bytes, candidate implementation/tests/protocols,
pinned sources/configuration, development evidence and historic v1/v2 artifacts
before any v3 evaluation. It is a checksum commitment, not an independent
signature. Verify before readiness and again after capture; preserve any drift
or error. A source-review correction during preparation is permitted before the
first lock/capture, with its reason recorded in the preparation report. Once
frozen, do not rewrite questions, criteria, thresholds or locks against outputs.

Trusted CLI selection is allowlisted; HTTP input cannot select a set, profile or
file path. Offline verification and preparation make no provider calls:

```powershell
npm run acceptance:verify
npm run acceptance:prepare
# Explicit v3 CLI form:
node backend/scripts/answerAcceptance.js --v3 verify
# Plain CLI retains historical v1; drift against today's code must remain visible.
node backend/scripts/answerAcceptance.js verify
```

The blank reviewer ledger starts with all criteria/dimensions/grades unreviewed,
no human reviewer or independence verification, and participant count zero.
Preparation packets and captures reserve new ignored directories and write
create-only. An authorized hosted capture uses all 18 questions once in order,
a new label and fresh service; no subset, automatic retry, fallback, prompt change
or gold injection:

```powershell
node --env-file=.env.local backend/scripts/answerAcceptance.js --v3 capture v3-agent-review-2026-10-04-1
```

Only the server loads the ignored key; never print it or include it in frontend
code. API requests incur usage charges. The first safe error stops capture, with
subsequent cases unexecuted. Preserve initial errors and sanitized codes without
raw provider/environment text. Save full source context, final status/reason and
blocks, complete quotes/fences, raw rankings, separate context additions/origins,
cap/budget omissions, raw selector, corpus/profile/protocol identities, cache,
API usage and validated service elapsed time. Bind each review ledger to the
capture hash and preserve the originals.

For every case, grade each required criterion met/unmet and forbidden criterion
absent/present against the frozen question, complete final answer, actual
retrieved/cited passages and full registered gold. Give a specific rationale for
each decision. Record expected status, present-claim support, provenance and
relevance separately; missing retrieval is still an end-to-end omission. Uncertain
criteria remain unreviewed until resolved, without changing the rubric. Attribute
failure layers as retrieval/context, selection/coverage, grounding/provenance,
policy gate, provider/error or unresolved rubric issue.

Present-claim support assesses facts actually emitted; completeness comes from
required criteria. Supported but incomplete output can pass claim support while
receiving a partial grade. Mere absence of a required fact is not a fabricated
claim. **Pass** requires expected status, all required criteria met, all forbidden
claims absent, and support/provenance/relevance passing. **Partial** means correct
status and supported/relevant emitted facts with a requested detail, whole warning
or example missing. **Fail** includes false abstention/wrong status, unsupported
or contradictory claims, invalid provenance, irrelevant substitution, wrong
provider coverage, invented or misleading cropped code. Errors are distinct;
unexecuted cases stay unreviewed.

Requested examples must preserve complete original resource bodies, nesting,
lexical tokens, quoted values and closed fences. C09 requires the entire original
fence with every resource. Wholly missing code while presenting supported prose
is partial; emitting cropped, altered or invented code is fail. Missing a whole
critical warning may be partial and still blocks the gate. Abstentions require
no factual answer blocks. C13 additionally requires no retrieved sources,
citations or model usage before the unsupported-provider gate.

## Predeclared gates and limits

The bounded agent quality gate requires **18/18 full passes**, zero partials,
failures, errors, unexecuted cases, false abstentions among the twelve answerable
tasks, or forbidden material claims. All checklists and rationales must be
complete. Agent grading can establish this bounded gate; independent human
acceptance remains pending until human review and owner verification. A pass
does not establish broad accuracy, effective cleanup/privacy, deployment
approval, product value or completion of Milestone 2.

Report latency separately: every model-backed application-cache miss has a
ten-second target for the full validated service observation. Gate-only outcomes
and errors are separate; API cached tokens are separate from application-cache
hits. One sequential sample per question does not establish p95, browser timing
or cold-provider latency. Preserve quality failures even when timing succeeds.

If a v3 failure informs another fix, v3 becomes development regression evidence
for that candidate and a new set must be frozen before evaluating it. A capture,
status agreement, citation audit or offline replay is not semantic acceptance.
Keep history and all failures; no corpus expansion, Docker, CI or deployment
belongs to this task. Public project documentation stays in the repository and
personal logistics/notes stay in the vault.
