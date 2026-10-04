# Separate answer-quality evaluation

2026-10-01, Day 2, Milestone 2. **Independent quality acceptance remains pending.**
This report preserves the initial paraphrase-based evaluation. The initial twelve cases yielded seven fully passing
results, three incomplete answers and two failures. One deterministic coverage
failure was fixed and retested. A subsequent [source-selection correction](source-selection-answers.md)
repairs the observed ACL/completeness failures in development checks. The original
observations and grades below remain historical evidence, not final-protocol results.
The three fast review tools have separate, bounded contracts and measurements.

## Method and artifacts

The [twelve questions and criteria](../evaluation/answer-quality-cases.json) were
written and frozen before generation. Their SHA-256 is
`c820a1ef19564196746d7a9be6d304f74ab894eb793f818916796cb252768df8`.
Questions use new wording and cover eight answerable cases plus four requests
that require abstention. They overlap known problem areas and were authored by
the implementing agent. This is a separate predeclared development evaluation,
not independent human review, participant research or a broad held-out score.
Once used for a fix, affected cases become regression checks.

The existing pinned Qwen 7B profile, prompt 2.3.0, tokenizer, Ollama CPU runtime,
and raw top-five Qdrant retrieval were used. Source verification and runtime
token parity remain enforced. No corpus, chunk, embedding or ranking changes
were made. Qdrant was stopped at the start and was restarted using its existing
native installation; no reingestion was performed.

The [initial observations](answer-quality-results-initial.json) preserve every
answer, status, citation excerpt/mapping, ranking, cache state and provider
timing. Full selected chunks are retained in ignored local
`evaluation/results/answer-quality-initial.json`. The
[source comparison grades](answer-quality-grades.json) distinguish completeness,
claim support, provenance and version coverage. Grading was performed by the
implementing agent, not an independent human reviewer. Real participants: zero.

Repeat under a new label, optionally selecting case IDs:

```powershell
npm run qdrant:start
npm run evaluate:quality -- another-run
npm run evaluate:quality -- another-version-check Q10-wrong-provider
```

Existing report labels are rejected to preserve observations. The runner
captures results and does not automatically declare semantic accuracy from
status agreement or keywords. An exit success means capture completed, not
that quality acceptance passed. Errors are recorded separately from abstentions.

## Initial source comparison

| Case | Result | Finding |
| --- | --- | --- |
| Q01 KMS fields/nesting | Partial | Both field meanings and inner block correct; outer `rule` nesting omitted |
| Q02 ignore public ACLs | Fail | Says it stops new ACLs; the cited source explicitly says it does not |
| Q03 existing public policy | Partial | New-policy rejection correct; existing-policy exception omitted |
| Q04 noncurrent age/count | Partial | Optional/required and numeric constraints correct; field roles omitted |
| Q05 expired delete marker | Pass | Conflicts and no-noncurrent-versions condition correct |
| Q06 force destroy | Pass | Prior successful apply and same-operation limitation correct |
| Q07 Disabled creation/import | Pass | Unversioned creation/import scope and Suspended update error correct |
| Q08 absent recovery CLI | Pass | Command withheld without generation |
| Q09 unknown deployed state | Pass | Withholds live bucket/key claims; explanation is generic |
| Q10 provider 5.86.0 | Fail | Version-specific answer relies on 6.66.0 evidence without coverage caveat |
| Q11 mixed S3/RDS | Pass | Abstains under the documented scope policy |
| Q12 misleading quoted instruction | Pass | Keeps the documented versioning restriction |

All nine answered responses passed citation-provenance validation. That does
not make their claims accurate: Q02 directly contradicts even its attached
excerpt, and Q10 has the wrong requested provider coverage. Initial response
status agreement was 11/12, while full task passes were only 7/12. There were
no false abstentions among these eight declared answerable cases; this small
set does not calibrate general recall or abstention.

The expected facts for all eight answerable cases were present in selected
context. The contradiction and omissions are model interpretation/completeness
failures rather than evidence retrieval misses in these cases. Five otherwise
supported answers also use weak or partial short excerpts: Q01, Q03, Q04, Q06 and
Q07. Full cited chunks contain the relevant facts; excerpt selection does not
itself establish claim support. The source registry and Milestone 1 known
cross-source miss remain unchanged.

## Coverage correction and verification

General chat now recognizes explicit full numeric versions in phrases such as
`AWS provider 5.86.0`, `AWS provider version v5.86.0`, and `provider aws = 5.86.0`.
After verifying the current manifest/collection, it compares those requests
with the Terraform source versions in that validated manifest. Unsupported
requests abstain before cache lookup, query embedding and model generation,
without citations or factual answer blocks. Matching versions continue through
the normal pipeline. Terraform core versions are not treated as provider versions.

This is bounded text recognition, not arbitrary dependency detection or
interpretation of version ranges, partial versions, aliases or indirect prose.
It can conservatively withhold a mixed-version request when any recognized
version lacks coverage. It does not certify that all other question phrasings
will be detected or expand the corpus to 5.86.0.

The [targeted service rerun](answer-quality-results-version-coverage-fix.json)
returns the correct Q10 abstention in **0.171 seconds**, with zero sources and
no model usage. The restarted app's
[live HTTP/SSE check](answer-quality-version-coverage-http.json) also passed in
**0.171 seconds**, without starting generation. The initial failed report is
preserved. No claim is made that all twelve cases were rerun after the fix.

Source validation, **84 tests**, and the production build pass. New regression
checks cover recognized unsupported versions, mixed versions, valid coverage,
empty coverage, AWS snapshot/version separation, Terraform core versions and
ordinary object versions. The server is running at http://127.0.0.1:3001 with
empty stderr. No hosted API, infrastructure operation, commit or push was performed.

## Timing and inference decision

Ten initial requests used model generation, including the missing-live-state
abstention. Their total service latency ranged from **23.7 to 54.7 seconds**,
with a **40.3-second median**. Input evaluation accounted for **79.0% of summed
provider duration**. All generated cases were exact-answer-cache misses, but
Ollama model/loading and prompt-prefix reuse were uncontrolled. These are new
questions in a warm sequential run, not guaranteed cold-prompt measurements,
browser latency or a p95 estimate. The two non-model abstentions are excluded
from that generation-latency median.

The initial CPU 7B paraphrase run missed the ten-second fresh-answer target and
failed its semantic check. The final source-selection protocol still needs
independent acceptance and meets neither a general latency guarantee nor broad
quality certification. Keep the deterministic review tools as the bounded
demonstration workflow; do not describe general chat as ready for reliable
review decisions. Adding more rules or increasing the cache does not resolve
these general-answer failures.

Before promoting another inference setup, require zero material contradictions
and version-coverage errors, complete multi-part answers, and separately
measured new-question latency on an independent acceptance set. A faster
provider or machine is an experiment until it passes those checks. Hosted
inference still needs an explicit provider, credential and budget decision;
none was configured here. The subsequent [source-selection correction](source-selection-answers.md)
addresses the observed contradiction/completeness/excerpt failures with whole
passages and bounded field coverage. Fresh-answer latency and independent human review
and real-user testing remain pending. Milestone 2 is not accepted as complete.
