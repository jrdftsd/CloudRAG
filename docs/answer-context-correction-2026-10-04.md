# Command-request and answer-context correction

The user authorized correction of v2's B04/B10/B11 failures, development checks,
and another frozen capture with agent review on 2026-10-04. V2's original 15 full
passes, two partials and one failure remain in the
[historical report](answer-acceptance-v2-agent-review-2026-10-03.md). V1/v2 are
development regressions for this changed candidate. Never refresh their locks
to conceal implementation drift.

## Candidate contracts

`command-request-1.0.0` recognizes immediate local exclusions such as “not a
shell command” and “No AWS CLI commands.” An exclusion never cancels a separate
positive request. Explicit AWS and Terraform command requests require both
families; ambiguous requests remain conservative. This is bounded lexical
syntax, not a semantic negation classifier. Commands still require executable
evidence in retrieved registered sections; API names and HCL do not satisfy an
AWS CLI request.

`document-scoped-context-1.0.0` adds answer-only retrieval for explicitly named
documents. Terraform names come from indexed resource titles with identifier
boundaries. AWS routing requires AWS/Amazon wording and a contiguous multiword
topic derived from the manifest or indexed root heading. Generic single words
and topic paraphrases do not establish routing. The lookup contains no evaluation
IDs, gold facts or user-selected file paths.

The original similarity query remains top five, unchanged for retrieval
benchmarking. Using the same question embedding, at most two requested documents
receive an embedding-identity/document-ID-filtered Qdrant query of three results
each. At most four distinct new points are added. Original duplicate points and
their scores are retained. Named-document points are considered first; unrelated
raw points follow. Each raw and additional payload must exactly match a chunk in
the validated ready corpus. No unregistered sections or linked pages are added.
Cancellation reaches raw and supplemental queries.

Complete chunks still undergo the existing prompt budget. A source may be omitted
whole if it cannot fit. At most nine sources can reach the selection stage;
final answers remain at most six complete passage blocks, each bounded to 3,800
characters. Complete warnings/code, strict schema, abstention, provider coverage,
API input/output bounds and citation validation remain. Model, hosted prompt
3.1.0, corpus bytes, embeddings and ingestion are unchanged. This does not promise
complete retrieval: a named document can contain more than three chunks, multiple
requests can exceed two documents/four additions, and lexical routing can miss a
paraphrase. The measured Milestone 1 ranking limitation remains.

Diagnostics separately record raw rankings, requested documents, supplemental
query scores, additions, origins, cap omissions and budget omissions. Source cards
label additions from named documents. Cached answer identity includes the actual
provider prompt and both new protocols, alongside the existing profile/schema/
question/dataset/embedding identities. The server alone loads the ignored key;
HTTP input remains question-only, without provider or path selection.

## Verified development progress

Pinned-source validation, all 135 tests and the production build pass. Focused
tests cover local negation/independent positive commands, identifier boundaries,
missing chunks, caps, duplicate provenance, payload drift, document filters and
cancellation. No corpus/chunker changes require a new ingestion or baseline claim.

Pre-freeze review also caught literal AWS root titles containing an internal S3
word. Keeping the full normalized indexed title as an additional metadata-derived
alias fixes that route; a regression distinguishes it from generic “versioning.”
This final routing completion passed the full 134-test check before the v3 freeze.
The final 135-test suite also checks v3 question reuse against the original
retrieval baseline and both prior acceptance sets, without changing legacy
selection behavior. Npm acceptance aliases now select allowlisted v3; the plain
CLI retains v1, and explicit `--v2` remains historical selection with visible drift.

One live capture reran exactly the saved B04/B10/B11 questions with local Ollama
embeddings/Qdrant and the fixed hosted profile. Source review found all six frozen
required items met and all three forbidden items absent. B04 now cites the complete
required bucket definition; B10 emits the wildcard and four API-operation names;
B11 cites normal/older read behavior and whole-version storage/charging. This is
known-failure development evidence, not a regrade of v2 or independent acceptance.
Full-service samples were 7.180s, 3.399s and 6.331s; no browser/p95 claim is implied.
See the [saved development report](answer-context-development-regressions-2026-10-04.json).

The separately prepared [v3 rubric](answer-quality-acceptance-v3.md) freezes new
questions and criteria before inference. Capture/grading must remain separate
from the development run. Agents and authoring/implementation relationships must
be disclosed; independent human acceptance and real-user testing remain pending,
with zero human reviewers and zero participants. Docker, CI and deployment remain
later work.
