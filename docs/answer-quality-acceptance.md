# Frozen answer-quality acceptance preparation

Prepared on 2026-10-03 for Milestone 2. **No acceptance inference or grading has
run. Independent acceptance is pending; real-user participant count is zero.**
The app remains on pinned OpenAI answers, local Ollama embeddings and Qdrant.
The [development report](hosted-inference-grades-2026-10-03.json) remains 23 full
passes and one MFA-detail partial. Preparation does not change that result or
complete Milestone 2.

## Questions and freeze

[answer-acceptance-v1.json](../evaluation/answer-acceptance-v1.json) contains
18 new questions in fixed order: 12 answerable and six requiring abstention.
Every requirement is explicit in its question. Stable evidence labels identify
the source sections; they are independent of chunk sizes and UUIDs. Answerable
criteria use registered sections, not facts elsewhere in a vendored file or
behind its links. Source documents and the fifteen-question retrieval baseline
are unchanged, including the known cross-source ranking limitation.

The implementing agent team authored this set after reviewing historical
failures. It is a separately frozen acceptance candidate, not an independently
authored or statistically representative held-out benchmark. Topic overlap with
development is intentional for risky warnings, code and abstentions; naming,
tag precedence, full lifecycle code, durability and delete/overwrite scenarios
extend coverage. Subagents reviewing preparation do not count as human reviewers
or research participants. A08 deliberately tests cross-source completeness;
do not hide a retrieval miss by changing the criteria or supplying gold context
to inference.

[The freeze record](../evaluation/answer-acceptance-v1.lock.json) records SHA-256
of the exact set/rubric, source manifest, registry, embedding and hosted profiles,
retrieval/chunking configuration and implementation, grounding/selection/provider
code and historical development sets/reports. The future capture verifies those
bytes and all vendored source hashes before readiness or any provider call.
Prompt-version text alone is insufficient identity. The lock is a reviewable
checksum commitment, not a signature or proof against deliberate replacement.
Do not regenerate it after evaluation to make drift disappear.

Candidate: `gpt-4.1-mini-2025-04-14`, hosted prompt `3.1.0`,
`source-selections-1.1.0`, raw top K=5; the unchanged Nomic digest/profile and
collection compatibility checks still apply. Capture also records runtime
dataset/embedding identities when retrieval occurs. Hosted input bounds and
API-reported usage retain their existing contracts.

## Offline preparation

```powershell
npm run acceptance:verify
npm run acceptance:prepare
```

Verify checks freeze/source integrity and case/criterion/evidence references.
Prepare creates a local packet with the frozen questions and complete gold
source sections plus a blank review ledger under ignored
`evaluation/results/acceptance-preparation-v1/`. It needs no key, Ollama, Qdrant,
network or answer generation. Existing directories cannot be overwritten. The
gold packet is for reviewers; the model receives only its normal retrieved
context. Every criterion and grade starts unreviewed; answers are absent.
The [checked-in blank ledger](../evaluation/answer-acceptance-v1-review-template.json)
also exposes all required review fields before a capture exists.

Keep the checked-in question file and this rubric available to the reviewer.
The packet separates full registered gold evidence from the actual retrieved
context saved during capture, so a reviewer can distinguish retrieval omissions
from selection omissions. A source-backed expected fact need not have been
retrieved successfully. A missing requested fact remains an end-to-end failure.

## Future capture and grading

Arrange an independent human reviewer who did not implement the answer system,
tune its prompt or author these criteria. Record an anonymous reviewer ID, role,
review date and relationship to development. An independent source reviewer is
distinct from a participant trying the product; participant count can remain
zero during independent source review. The owner must verify independence;
a self-entered attestation or automated worksheet is not proof.

When evaluation is authorized, use a new run label and the fixed hosted profile:

```powershell
# Paid API calls; explicitly invoke only when ready to evaluate.
node --env-file=.env.local backend/scripts/answerAcceptance.js capture acceptance-1
```

The capture command is separate from the existing development runners. It
reserves a new local directory before readiness, runs all 18 cases in order in
a fresh service process, and saves complete observations with create-only case
files. No subset, prompt tweak, custom HTTP provider/path, automatic retry or
fallback is offered. First provider/error outcome stops the run; remaining cases
are unexecuted, not abstentions. Preserve readiness failures too. A new label is
required for a deliberate rerun and its reason must link to the earlier record.
Do not send reviewer gold evidence to the model.

Capture includes final status/reason, answer blocks and exact quotes, full
selected source text and source identities, raw rankings/omitted IDs, API usage,
cache state and full validated service latency. Errors retain sanitized codes,
not raw provider messages, environment contents or credentials. A capture hash
binds the generated ledger to that saved run. Copy the blank ledger to a new
review file, verify this hash before review, and retain the unmodified originals.
Capture completion only means observations were saved.

For each case, the reviewer reads the question, each frozen criterion, answer
and complete cited/retrieved source text, then compares them to the gold sections.
Fill each required criterion as met or unmet, each forbidden claim as absent or
present, and give a short rationale with a citation/block or source-section
reference. Mark uncertainty unreviewed and resolve it explicitly; do not infer
semantic quality from matching status, a keyword or valid source provenance.

Judge these separately in the ledger:

- **Status/abstention:** expected answerable cases must answer; an error is not
  abstention. Unsupported facts require abstention on the whole requested task.
- **Completeness/support:** every requested fact, warning, negation, condition,
  numeric value and code component is present and supported by the pinned section.
- **Citation provenance:** IDs, quote bytes, source revision/version and code
  provenance are valid. This check alone cannot earn a semantic pass.
- **Relevance:** passages answer the requested task; generic background or a
  true but unrelated passage cannot replace a requested fact. Adjacent background
  within a necessary complete source atom is acceptable if it adds no misleading
  claim or apparent approval. No free factual paraphrase is required.

Code must preserve complete requested resource bodies and nested blocks, all
lexical tokens/quoted values and closed fences; full upstream examples are
acceptable. Do not demand a new invented example or cut warnings to improve
brevity. Abstentions require no factual answer blocks; gate-specific requirements
(A13 has no sources/usage) are additional to the general abstention contract.

Assign **pass** only when expected status, all required criteria, support,
provenance and relevance pass, with every forbidden claim absent. Assign
**partial** when status is appropriate and present facts are supported but a
requested detail/warning/code component is missing. Assign **fail** for wrong
status, false abstention, material contradiction, unsupported claim, wrong
provider coverage, invalid provenance, invented/incomplete misleading code or an
irrelevant substitute. Record errors separately and unexecuted cases unreviewed.
Omitting a whole requested example while returning supported prose is partial;
emitting a cropped resource body, missing braces/fence, substituted code tokens
or invented configuration is fail. Complete copied code that omits another
requested fact is partial when it adds no unsupported or misleading claim.
Missing a critical warning can be partial at case level but still blocks the
overall decision. Preserve both the case grade and a failure-layer note:
retrieval, selection/coverage, grounding/provenance, policy gate, provider/error,
or unresolved rubric issue. Do not revise an ambiguous criterion retroactively.

## Predeclared decision and failure governance

For this bounded set, the quality gate requires **18/18 full passes**, zero
partials/failures/errors/unexecuted cases, zero false abstentions among the 12
answerable cases, and zero forbidden material claims. No average score can
compensate for a contradiction, lost warning, missing code structure, invented
command, uncovered provider or deployed-state assertion. All checklist fields
and rationales must be complete and the owner must verify the independent human
review. Until then the decision remains pending. Passing this bounded gate would
not establish arbitrary-topic accuracy, deployment approval or real-user value.

Keep the ten-second target separate: report every full validated service
observation with cache/usage, and test whether each model-backed application-cache
miss is at most ten seconds. Gate-only cases and errors do not count as model
answers. Report provider cached tokens separately. One sequential sample per
question establishes neither p95, cold-provider performance nor browser latency;
cached repeats belong in a separately labeled performance run. Quality results
are retained even if latency fails. Milestone acceptance is still an owner decision
with real-user testing tracked independently.

Freeze before inference. Do not adjust question wording, gold evidence,
thresholds, output prompt or system behavior against this acceptance run. Preserve
all initial outputs and grades. If a failure informs a fix, v1 becomes a
development regression set for that changed candidate; author and freeze another
acceptance set before evaluating it. A capture/status/replay success cannot erase
semantic failures. Preserve the initial credit exhaustion, initial hosted nesting
omission and the historical MFA partial. A03 asks only indexed MFA values and
optionality; A18 explicitly asks absent dedicated-section action/device facts.
Neither changes or regrades historical T02.

No Docker, CI, deployment, corpus expansion, inference-profile change or frontend
credential access is part of this preparation. Repository docs are public project
knowledge; participant/session logistics and personal notes remain in the vault.

Offline preparation checks are recorded separately in the
[preparation verification record](answer-quality-acceptance-preparation-2026-10-03.json).
That record contains no generated answers or semantic acceptance grades.
