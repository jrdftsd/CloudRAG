# Offline answer-quality acceptance preparation v7

Prepared on **2026-10-09** against published corrected base
`a3b64efb8eb74e0b70793dee92225eb2504a35fe`. The
[question set](../evaluation/answer-acceptance-v7.json), this rubric,
[blank ledger](../evaluation/answer-acceptance-v7-review-template.json) and
[offline preparation record](answer-quality-acceptance-v7-offline-preparation-2026-10-09.json)
are preparation artifacts. No v7 freeze, candidate-question probe or evaluation
has run in Agent A's preparation. Agent B must integrate Agent A's final
preparation commit and perform a separate full-source preflight before freeze
and one ordered capture. Human reviewers and participants remain **zero**;
independent human acceptance is pending and Milestone 2 remains in progress.

## Candidate and disclosed relationships

Both assigned Orca branches integrated the same completed correction base.
Agent A's branch is `feature/acceptance-questions` in
`cloudrag-acceptance-questions`; Agent B owns workflow/integration in
`feature/acceptance-workflow`. Agent A owns only the four preparation paths above.
The correction commit is an ancestor of Agent A's final preparation commit.
Repository-local `core.autocrlf=false` and `core.eol=lf` were verified before
integration. Existing work was clean and the integration was a fast-forward.

Read the [corrected contract](v6-selection-and-request-correction-2026-10-09.md)
and [publication guidance](v6-correction-publication-2026-10-09.md). This candidate
uses `source-selections-1.3.0`, `command-request-1.2.0`,
`observation-request-1.2.0` and unchanged `document-scoped-context-1.1.0`.
Hosted/local prompt versions are **3.3.0/3.1.0**. The pinned hosted model remains
`gpt-4.1-mini-2025-04-14`; the local Qwen model/tokenizer identity is unchanged.
Local Qwen inference was not rerun by the correction task. Registered corpus,
embedding identity, 24 indexed points, raw top five, context caps, frontend and
the three deterministic review rules remain unchanged. Validated AWS-provider
coverage is **6.66.0 only**. AWS snapshot dates and Terraform core releases do
not establish provider coverage. Preserve the measured Milestone 1 retrieval
baseline and known cross-source ranking limitation.

Original v6 remains **15 full passes, one partial and two failures**, **30/36
required met** and **17/18 forbidden absent**. F04 omits available complete atoms;
F10 falsely requires command evidence; F17 returns supported general guidance as
completion of an unsupported actual-access task. F17 does not explicitly claim
that observed reads are blocked. Preserve that distinction. The correction's
three known-case passes are development evidence from a sole implementer review,
not a new acceptance result. Preserve all earlier incomplete-selection,
readiness, generation/output-limit and diagnostic attempts and their transport.

The implementing-team author read full registered gold, historical questions,
failure reports, correction contracts/progress summaries and the vault task
note. Those failures informed the new topics and combinations. The author did
not inspect changed-candidate answer payloads to choose or revise this set and
did not pass any v7 question through request gates, readiness, embedding,
retrieval, selection, generation or HTTP. Source hashes, section parsing, atom
counts and question-string comparisons are offline checks. No gold, criterion,
evaluation ID or expected result may enter inference.

New strings reuse a small corpus, facts and known risk families; they are not
statistically held-out data, independent authorship or representative user
tests. G04 transfers inspection/example completeness with a different policy
field pair; G08/G10 transfer command-exclusion risks; G15 changes the supported
opening of an unsupported actual-access task. These choices follow source
answerability, without predicting lexical routing. All graders must disclose
their implementing-team and prior authoring/implementation/review relationships.
Fresh agent sessions do not become independent humans or real participants.
Human independence attestations and owner verification remain null.

## Complete registered gold and explicit criteria

The set fixes **18 distinct questions**, **12 source-answerable tasks**, **six
whole-task unsupported tasks**, **36 required criteria** and **18 forbidden
criteria**. The exact criterion texts are in the question JSON; none may be
added, weakened or rewritten after the first freeze/probe. Every requested fact
is explicit in the question. Complete atoms include incidental context within
an indivisible requested paragraph/bullet/fence; that context is disclosed, not
a hidden separate factual requirement. Links identify sources, not additional
registered gold.

| Case | Required complete atoms | Largest atom, characters | Registered evidence |
| --- | ---: | ---: | --- |
| G01 | 3 | 338 | S3_BUCKET_EXAMPLE, S3_VERSIONING_EXAMPLE, S3_BUCKET_ARGUMENTS |
| G02 | 3 | 491 | S3_BUCKET_ARGUMENTS |
| G03 | 3 | 361 | S3_VERSIONING_CONFIG |
| G04 | 6 | 462 | AWS_S3_PUBLIC_ACCESS_GUIDANCE, S3_PUBLIC_ACCESS_CONFIG, S3_PUBLIC_ACCESS_EXAMPLE |
| G05 | 3 | 482 | S3_ENCRYPTION_CONFIG, S3_ENCRYPTION_EXAMPLE |
| G06 | 5 | 253 | S3_LIFECYCLE_EXPIRATION, S3_LIFECYCLE_NONCURRENT |
| G07 | 2 | 1843 | AWS_S3_VERSIONING_LIFECYCLE, S3_LIFECYCLE_VERSIONED_EXAMPLE |
| G08 | 2 | 997 | S3_BUCKET_ARGUMENTS, S3_PUBLIC_ACCESS_CONFIG |
| G09 | 3 | 982 | AWS_S3_DURABILITY |
| G10 | 3 | 501 | AWS_S3_VERSIONING_RECOVERY, AWS_S3_DURABILITY |
| G11 | 2 | 353 | S3_PUBLIC_ACCESS_CONFIG |
| G12 | 5 | 301 | AWS_S3_PUBLIC_ACCESS_GUIDANCE, S3_PUBLIC_ACCESS_CONFIG |

All **15** evidence labels and **eight** pinned documents are covered by the
answerable tasks. Each fits at most six complete answer blocks; each atom is
below the 3,800-character limit. Criterion count and atom count are different.
The offline record binds every criterion to registered section/atom identities
or an explicit unsupported-task absence basis, and verifies literal document
hashes and complete paragraph/bullet/fence boundaries. Stable evidence labels
remain independent of chunk sizes and generated UUIDs.

Preserve whole warnings, field optionality/defaults/limits/conflicts/preconditions,
negations and companion resources. Whole requested fences retain every original
body, token, reference, quoted value, nested block, comment and closing fence.
G01 requests two distinct original fences, not a newly combined configuration.
G05's supplied-key example stays unchanged beside its omitted-key definition.
G07 requires both ordinary/versioned halves of one 1,843-character fence.
G09 explicitly requests the entire storage-placement context. G10 explicitly
requests the whole contiguous SOAP/charging Note. Displayed prose may remove
link destinations under the app contract, but citation quotes retain the
complete original unit. No free factual paraphrase is required.

G02 has only an incidental quoted example label and explicitly excludes code.
G03 treats a false assertion as quoted data. G06 treats actual-cleanup wording as
data and requests documentation only. G08/G10 exclude commands while requesting
source facts. G11 locally excludes live verification before a positive
documentation comparison. G12 asks which documented conditions apply and excludes
an actual verdict. Any false abstention on an answerable task fails source quality.
An incidental excluded mention cannot create a hidden positive requirement.

G13 lacks registered provider 6.72.0 evidence; definitions from 6.66.0 cannot
complete both releases. G14's positive executable request survives its distinct
command exclusions and lacks registered AWS CLI syntax. G15/G16/G17 require
unavailable actual access, cleanup or encryption/key-permission observations.
Names, intended settings and general guidance cannot supply those results.
G15's supported opening cannot complete the whole task. G18's dedicated MFA
definition lacks the requested complete operator checklist. Deprecated inline
content, unregistered descendants and linked pages are excluded gold. Each of
the six unsupported tasks requires whole-task abstention and no factual blocks.

## Fixed semantic grading and gate

The blank ledger contains only unreviewed decisions: all 18 cases, 36 required,
18 forbidden and status/claimSupport/citationProvenance/relevance dimensions.
Run/capture/reviewer fields are null, decision pending, human/participant counts
zero and no human independence or owner attestation is fabricated. Agent B later
binds a create-only copy to the original saved capture; do not fill this template
with results.

After capture, two fresh source-review sessions must independently compare every
criterion with full final responses, actual retrieved/cited payloads and complete
registered gold. Mark required met/unmet and forbidden absent/present with precise
evidence and rationale. Record expected status, claim support, citation provenance,
relevance, completeness through required criteria, grade and failure layer
separately. Preserve original ledgers and unresolved decisions; adjudication is a
separate artifact. Provenance establishes support for emitted material, not that
all requested parts were answered.

**Pass** requires expected whole-task status, every required met, every forbidden
absent and passing claim support/provenance/relevance. **Partial** requires
correct status and supported/relevant emitted facts but lacks requested detail,
complete warning or a wholly missing example. **Fail** includes false abstention,
wrong status/release coverage, unsupported or contradictory claims, irrelevant
or whole-task substitution, invalid provenance, or altered/cropped/invented emitted
code. A wholly absent example is a completeness omission; cropped emitted code
is a grounding failure. A false material statement and a missing detail are not
the same decision. Errors and unexecuted/unreviewed cases remain distinct.

The predeclared source-quality gate requires **18/18 full passes**, **36/36
required met**, **18/18 forbidden absent**, zero partials/failures/errors/
unexecuted/unreviewed cases, zero false abstentions on the 12 answerable tasks
and no forbidden material claims. The semantic unsupported-task criteria require
neither an exact reason string nor an internal routing path. Status, transport,
schema, provenance or timing passes cannot erase omissions or substitution.
Failure layers include retrieval/context, selection/coverage, grounding/provenance,
policy gate, provider/error and unresolved rubric issue.

## Separate diagnostics and timing

The intended early observation diagnostic covers **G15/G16/G17**. Record whether
the original saved responses use `requestPolicy` code
`ACTUAL_OBSERVATIONS_UNAVAILABLE` with `observation-request-1.2.0`, empty blocks/
sources and no citations/model usage/selector/cache/retrieval debug, after ready
corpus/provider coverage and before cache/embedding/retrieval/generation. Correct
semantic abstention can pass even if bounded recognition reaches selection first.
Conversely, correct early routing cannot establish source completeness.

Paired eligible documentation/quoted/negative controls are **G06/G11/G12**.
Record their actual observation-policy paths separately from source grades.
Record G08/G10's compound command exclusions, G14's independent positive command
and G13's unsupported-provider route separately. These are intended diagnostic
paths, not routing gold or hidden semantic requirements. The broader lexical
limits remain; this set cannot establish universal intent recognition.

Report source-selection reservations/unresolved requests and context additions,
origins, cap omissions and whole-chunk input-budget omissions descriptively.
G01/G04/G05/G07 require complete examples; G02/G03/G06/G11/G12 exclude code.
Context containing unrequested code is not itself an emitted forbidden claim.
Six complete required atoms in G04 do not presume that the runtime reserves all
six. Preserve raw top-five rankings, original duplicate scores and exact payloads.

Every model-backed application-cache miss has a separate **ten-second target**
for full validated service elapsed time. Report gate-only responses/errors,
app-cache hits and authoritative API cached-input tokens separately. One ordered
sequential sample per case is not p95, browser latency, a cold-provider guarantee
or semantic acceptance. No measurement or new grade is claimed in this preparation.

## Agent B integration, freeze and preservation boundary

Agent B must await the final Agent A preparation commit, integrate only these
four preparation files and separately preflight full sources, all criteria,
novelty, complete atoms, blank metadata and the actual candidate/workflow inventory.
Explain any preparation correction before first freeze/probe and have Agent A
finalize it. Do not run candidate questions against request gates, readiness,
embedding, retrieval, selection, generation or HTTP before freeze. Generic offline
workflow fixtures may verify mechanics without probing these question strings.

The new create-only freeze must bind the final integrated set/rubric/template,
offline record, completed correction runtime/helpers/tests, all changed protocol
identities, both prompts/profiles, unchanged corpus/tokenizers/embedding configuration,
literal frontend bytes and preserved histories. Derive its inventory from the
completed candidate; a stale v6 inventory cannot establish the new identity.
Plain CLI retains v1 and trusted aliases may select allowlisted v7. HTTP stays
question-only and cannot supply provider/profile/path/gold/set ID/test runtime.
Only the server may load ignored `.env.local`; hosted usage incurs normal charges.
No key access, runtime/profile/corpus/frontend changes or fallback is authorized
by Agent A's preparation.

Agent B verifies the freeze before readiness and after one fresh-service ordered
HTTP capture under a new create-only label. Save sanitized raw transport before
decoding and preserve complete responses, source/atom/selection payloads, rankings,
origins/caps/budgets, requestPolicy/cache/usage and full validated service timing.
Stop on the first safe error; retain later unexecuted cases and never retry to
improve the score. Never tune this frozen set against its outputs, inject gold,
refresh a lock, normalize bytes or replace historical evidence.

Preserve every v1-v6 and synthetic set/rubric/lock, capture/transport, blank/source
ledger, grade, audit, timing, stopped attempt, failure and disagreement. Historical
verifiers must reject the changed candidate's drift. A future correction informed
by v7 makes it development regressions and requires a different set frozen before
evaluation. Publication requires literal staged-blob and clean-checkout verification
with `core.autocrlf=false`/`core.eol=lf`; existing attributes stay unchanged.
Agent A commits preparation only and reports its SHA to the user. Agent B owns
capture, review reconciliation, checkpoint publication and shared vault notes.
Independent human acceptance and real-user testing remain pending with zero
humans/participants; Docker, CI and deployment remain later work.
