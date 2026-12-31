# CloudRAG

An AWS and Terraform retrieval assistant under development. **Milestone 2: Local RAG
Application** was accepted by the owner as a bounded prototype on 2026-12-16; general S3
Q&A remains experimental. See the [acceptance record](docs/milestone-2-acceptance-2026-12-16.md).
**Milestone 3: Docker and CI** was completed on 2026-12-20. Deployment has not started.

The first bounded change-review prototype is implemented: enter the provider
version, observed current versioning state, and proposed state to check the
documented Enabled/Suspended → Disabled restriction. It shows missing state,
unsupported provider versions, and inspectable source evidence. This one rule
uses no model generation; local HTTP checks measured a 10.6 ms median response.
See [versioning review](docs/versioning-review.md) for scope and measurement limits.

A second fast review compares the four proposed bucket public-access flags with
the user's selected all-four-enabled project requirement. It identifies conflicts,
keeps unknown values visible, and explains each flag with pinned documentation.
See [public-access review](docs/public-access-review.md). Matching the requirement
does not establish effective access or approve deployment.

A third fast review distinguishes current-object expiration from noncurrent
version cleanup. It compares supplied days and retained-version counts with an
explicit age-only project threshold. See [retention review](docs/retention-review.md).
Matching fields do not prove effective deletion or rule coverage.

## Current state

- Eight official S3 documents vendored with SHA-256 checksums.
- Five Terraform resource documents pinned to provider **v6.66.0**, commit
  `351a07f09bffcde77bddcc35060e3da3e9a591ee`.
- Three AWS S3 guidance documents stored as dated, content-addressed snapshots.
- JSON Schema 2020-12 contracts for Document, Evidence, Chunk, EmbeddingConfig,
  and the retrieval benchmark.
- Sixteen stable evidence labels bound to actual source sections.
- Fifteen benchmark questions: five direct, four paraphrased, three cross-section,
  and three out-of-corpus.
- Offline integrity validation and generation, streaming, and retrieval tests.
- A Markdown-aware chunker with deterministic UUIDv5 IDs and preserved fenced code.
- A pinned, hash-verified Nomic tokenizer and an offline chunk preview command.

**Local embeddings are now implemented and verified.** The installed model is
nomic-embed-text:v1.5, pinned by its full digest in config/embedding.local.json.
It produces 768-dimensional vectors. The configured 2,048-token boundary and
truncate=false behavior are verified against the local runtime. All 25 chunks
and all 15 benchmark questions have been embedded successfully.

**Milestone 1 is implemented and evaluated.** Local Qdrant stores 25 points;
serialized ingestion, profile checks, stale cleanup, and CLI search work.
The first development benchmark reaches 100% Hit@3 and 95.8% Recall@3. One
cross-source question still misses its AWS guidance; see the results report.

## Validate the foundation

Requires Node.js 22.12 or newer; Node.js 24 is recommended for this scaffold.
No model server, vector database, API key, or Python installation is required.

```sh
npm ci
npm run validate
npm test
npm run chunks:preview
```

Validation checks all source byte hashes, provenance, exact evidence selectors,
schema conformance, benchmark references, and question-class coverage. Tests
run in one Node process to work in environments that restrict child processes.

## Layout

```text
backend/
  schemas/         Document, Evidence, Chunk, EmbeddingConfig, Benchmark
  scripts/         Offline baseline validator
  tests/           Integrity and contract regression tests
  src/chunking/    Markdown parser, chunker, UUIDs, and token counter
  src/embeddings/  Digest-checked local Ollama embedding provider
  src/retrieval/   Qdrant storage, ingestion, readiness, locks, and metrics
config/            Verified local embedding and Qdrant profiles
data/
  terraform/       Immutable upstream Markdown
  aws/             Official AWS Markdown snapshots
  corpus-manifest.json
  evidence-registry.json
  tokenizers/      Pinned offline tokenizer assets
evaluation/        Fifteen-question retrieval benchmark
docs/              Public architecture, contracts, evaluation, and ADRs
frontend/          React app, POST SSE parser, and Vite configuration
```

## Project contracts

- [Architecture and milestone status](docs/architecture.md)
- [Product direction and bounded review prototype](docs/product-direction.md)
- [Synthetic S3 review validation kit](docs/review-validation-kit.md)
- [Implemented versioning review and measured checks](docs/versioning-review.md)
- [Public-access requirement review and measured checks](docs/public-access-review.md)
- [Noncurrent retention review and measured checks](docs/retention-review.md)
- [Versioning user-test guide and blank feedback sheet](docs/versioning-user-test.md)
- [User testing: host guide](docs/user-test-host-guide.md) and [tester sheet](docs/user-test-tester-sheet.md)
- [Source, evidence, and chunk contracts](docs/ingestion-contract.md)
- [Chunker implementation and preview](docs/chunking.md)
- [Embedding identity and collection compatibility](docs/embedding-contract.md)
- [Verified local embedding setup](docs/embeddings.md)
- [Benchmark and metric definitions](docs/retrieval-evaluation.md)
- [Local Qdrant setup](docs/qdrant.md)
- [Qdrant in Docker](docs/docker-qdrant.md)
- [App and Qdrant in Docker](docs/docker-app.md)
- [CI checks](docs/ci.md)
- [Measured retrieval results](docs/retrieval-results.md)
- [Phase 1 acceptance and gap review](docs/phase-1-review.md)
- [Local RAG app and answer contract](docs/local-rag.md)
- [Milestone 2 development checks](docs/milestone-2-checks.md)
- [Local answer performance and quality review](docs/answer-performance.md)
- [Preserved separate answer-quality evaluation](docs/answer-quality-review.md)
- [Source-selection correction and development checks](docs/source-selection-answers.md)
- [Measured source-selector inference decision](docs/selector-inference-decision.md)
- [Hosted inference and API access status](docs/hosted-inference.md)
- [Frozen answer-quality acceptance set and grading workflow](docs/answer-quality-acceptance.md)
- [Measured agent review of the frozen answer-quality candidate](docs/answer-acceptance-agent-review-2026-10-03.md)
- [Corpus attribution](data/NOTICE.md)

## Run the retrieval baseline on Windows

Requires Node.js 22.8+, Windows PowerShell, and Ollama with
the pinned model. Qdrant 1.19.1 runs natively; Docker is not required.
If Windows Smart App Control blocks it, use [Qdrant in Docker](docs/docker-qdrant.md):
run `docker compose -f compose.db.yaml up -d` instead of the two `qdrant` commands here and below.
To run the app and Qdrant together in Docker, see [CloudRAG in Docker](docs/docker-app.md).

```powershell
npm run qdrant:install
npm run qdrant:start
npm run ingest
npm run search -- "How do I enable S3 versioning?"
npm run evaluate:retrieval
```

The Qdrant executable is checksum-pinned under `.tools/`; data and logs live under
`.local/qdrant/` in the project. Back up those database files together with
`data/generated/collections/`. These directories and raw generated results are
ignored by Git. Do not copy the project while the database is writing.

`npm run ingestion:verify` performs a controlled live stale-point cleanup test.
`npm run embeddings:verify` rechecks local model behavior; no API keys are needed.

## Run the answer app locally

Save `OPENAI_API_KEY` in the Git-ignored `.env.local` on the server. `npm start`
loads that file with Node's `--env-file` flag; do not put the key in frontend
variables. API usage is billed. Ollama still supplies local embeddings and
Qdrant still stores the existing index.

```powershell
npm run qdrant:start
npm run build
npm start
```

Open http://127.0.0.1:3001. The default versioning-review view verifies pinned
documents offline and does not require a running model or vector database.
Choose **S3 questions** for OpenAI answers using GPT-6 Luna, with Ollama
embeddings and Qdrant running. The interface supports source citations,
abstention, cancellation, and retrieval inspection. Answer text is buffered until
citation validation completes. The view displays the provider and explains that
questions and selected sources go to OpenAI. Provider/billing failures are visible.
For the pinned local Qwen 7B alternative, run `npm run start:local`; it requires
the installed generation model and no API key. There is no automatic fallback.
History is display-only. See docs/local-rag.md for the contracts and validation limits.
Use `npm run review:verify` against the running app to repeat synthetic review checks.
Use `npm run review:public-access:verify` for the public-access requirement checks.
Use `npm run review:retention:verify` for the noncurrent-retention checks.
Use `npm run evaluate:quality -- another-run` for the separate predeclared answer
evaluation. A saved run label cannot be overwritten; capture success is not a
semantic-quality pass. See the quality report for grading and timing limits.

Milestone 1 is complete. Milestone 2 local implementation and initial development
checks are complete. The separate twelve-case quality evaluation found an ACL
contradiction, three incomplete answers, and a provider-coverage error. Coverage
and the observed answer failures have been corrected in development checks.
Answers now copy complete selected passages, with bounded named-field coverage;
source copying still requires completeness/relevance review. Independent acceptance
remains unresolved. Broad answer quality and abstention are not calibrated. Docker,
CI and deployment remain later milestones.

The user authorized hosted app activation on 2026-10-03. `npm start` now uses
`config/generation.openai.json`; the local alternative remains available. The API
key is stored in ignored `.env.local`; validation, 99 tests and build pass, and
the actual key is absent from the frontend build. After the replacement key, generation
passed. Hosted prompt 3.1.0 took 2.12–2.78 seconds (2.34-second median) across
20 model-backed development requests; four other cases used pre-generation
gates. Source review gives 23 full passes and one retained MFA-detail partial
across the 24 cases. Browser activation checks returned fresh answers in 2.7s
and 3.3s, with an identical cached repeat in 0.8s; a final restart check took 4.4s.
The final cached repeat took 1.2s. These observations are not a latency guarantee.
Independent acceptance remains pending. See
[hosted inference](docs/hosted-inference.md) and
[app activation](docs/hosted-app-activation-2026-10-03.md) for checks and limits.

The original separate v1 acceptance candidate fixed 18 questions, source-backed
criteria, a SHA-256 freeze and an offline reviewer packet before inference. Its
[historical workflow](docs/answer-quality-acceptance.md) preserves that preparation
stage and quality gate. It does not change the 23-pass/one-partial development
result or accept Milestone 2.

The user subsequently authorized capture and agent review while no human testers
are available. Two separate review agents agree on 17 full passes and one partial
across the frozen 18 cases. The versioning answer loses the selected `status`
definition during named-field filtering, so the 18/18 quality gate is not met.
All 15 model-backed requests take 2.39–5.34 seconds; status agreement and exact
citation checks pass, but do not erase that completeness failure. Sources,
questions, criteria and inference code remained unchanged during that v1 run. See the
[agent review report](docs/answer-acceptance-agent-review-2026-10-03.md).
Independent human acceptance and real-user testing remain pending with zero
participants; the original development grades and failure reports are preserved.

The subsequently authorized correction uses `source-selections-1.2.0` and
preserves explicit bare fields through bounded catalog/list syntax. Offline A03
replay retains the formerly lost `status` definition; 116 tests, source validation
and production build pass. The separately frozen v2 run and two disclosed agent
reviews give **15 full passes, two partials and one failure**: two retrieval
omissions and one false command-negation abstention. Its 18/18 gate is not met.
Model-backed service samples take 2.180–4.496 seconds. See the
[correction and v2 report](docs/answer-acceptance-v2-agent-review-2026-10-03.md)
for exact criteria, provenance, timing and limitations. Human acceptance and user
testing remain pending with zero participants; Milestone 2 stays in progress.

At that stage, npm acceptance aliases selected v2; its prepared run already exists.
Read [v2's frozen rubric](docs/answer-quality-acceptance-v2.md) for its historical
evaluation. The plain CLI retains v1 selection; both original locks correctly
reject current-code drift and must never be refreshed to hide a changed candidate.

The authorized 2026-10-04 correction handles immediate negated command requests
and retrieves bounded extra chunks from explicitly named indexed documents.
Raw top-five rankings, pinned sources, model/prompt, complete warnings/code and
the server-only key boundary remain. The three original B04/B10/B11 questions
pass new live development checks; their original v2 failures remain intact.
Source validation, **135 tests** and production build pass, and the corrected app
is running with verified readiness and HTTP profile/path rejection.

Separately frozen v3 has 18 new questions, 52 criteria and 99 file hashes. One
capture and two disclosed agent source reviews agree on **18 full passes**:
34 required items met, 18 forbidden items absent. Its bounded agent quality gate
and 54 mechanical audit checks pass. Fourteen model-backed requests take
2.259–4.479 seconds, median 2.577 seconds. See the
[v3 report](docs/answer-acceptance-v3-agent-review-2026-10-04.md) and
[correction contract](docs/answer-context-correction-2026-10-04.md).
The set reuses corpus/facts and implementing-team authors/graders; it is not
statistically held out or independent human acceptance. Human reviewers and
participants remain zero; Milestone 2 remains in progress.

`npm run acceptance:verify` and `npm run acceptance:prepare` now select allowlisted
v3, without provider calls. Preparation is create-only and already exists.
Read [v3's frozen rubric](docs/answer-quality-acceptance-v3.md) before any follow-up;
explicit `--v2` remains available to expose its historical drift. Keep all three
locks and original reports. Broader representative evaluation and human review/
usability remain open; a changed candidate needs a fresh freeze before evaluation.

Repository documentation is the project source of truth; Obsidian is a personal
engineering notebook stored separately from this repository.

The [checkpoint publication checks](docs/checkpoint-publication-2026-10-04.md)
verify this state in a fresh Git checkout: validation, 135 tests, build and the
99-file v3 freeze pass. Git preserves literal bytes for checksum-bound paths,
including their existing LF/CRLF endings. Keep historical locks intact. Ignored
keys, vector data, raw packets and the separate vault remain local.

GitHub repository: [jrdftsd/CloudRAG](https://github.com/jrdftsd/CloudRAG).


The authorized 2026-10-05 broader synthetic evaluation kept the app unchanged.
Thirty frozen tasks cover S3 questions and the three existing review tools. Two
disclosed agent source reviews agree on **28 full passes and two failures**:
a false command-gate abstention and an irrelevant example returned for missing
live-state observations. All 12 deterministic review tasks pass; the predeclared
30/30 quality gate fails. Source validation, **152 tests** and production build
pass. Fourteen model requests take 2.158–5.928s, median 2.809s; gates and reviews
are timed separately. See the [broader evaluation report](docs/synthetic-task-evaluation-v1-agent-review-2026-10-05.md)
and [frozen rubric](docs/synthetic-task-evaluation-v1.md). Human reviewers and
participants remain zero; Milestone 2 remains in progress. The subsequent
[publication checks](docs/synthetic-evaluation-publication-2026-10-05.md) document
exact staged/checkout bytes and the required Git LF checkout configuration.

Use `node backend/scripts/syntheticTasks.js verify` for offline verification of
the new evaluated working-copy freeze. Existing npm acceptance aliases still
select v3. Preserve all original locks/captures/grades; any correction informed
by the new failures needs known-failure development checks and a different set
frozen before evaluating the changed candidate.


The authorized 2026-10-05 correction now fixes the two preserved synthetic
failures as development regressions. Bounded coordinated command exclusions
allow Q12's documentation answer; a new actual-observation policy makes Q14
abstain before retrieval/generation. Both known questions pass a new live HTTP
run (4.317s answer and 0.214s abstention); source validation, **170 tests** and
production build pass. Read the [correction contract and evidence](docs/answer-request-policy-correction-2026-10-05.md).
The model/prompt, corpus, raw retrieval and review rules remain unchanged. The
original 28 passes/two failures and all earlier histories retain their bytes.
Current v3 and synthetic verifiers correctly reject changed runtime identity;
never refresh their locks. These sets are now development history for this
candidate. A different set must be frozen before another quality evaluation.
Human reviewers/participants remain zero; Milestone 2 remains in progress.


The separately frozen v4 capture ran once on 2026-10-05; source grading completed
on 2026-10-06 from those unchanged saved answers. Two disclosed agent reviews
agree on **18 full passes**, **36 required met** and **18 forbidden absent**.
The bounded source-quality gate and **216 mechanical checks** pass; validation,
**179 tests** and production build passed before capture. All 14 model-backed
cache misses took 2.404–4.226s (median 2.756s). The separate early observation-gate
diagnostic is **2/3**: D16 correctly abstains after retrieval/model selection
rather than taking the intended early policy path. See the
[v4 review and routing gap](docs/answer-acceptance-v4-agent-review-2026-10-06.md).
Human reviewers/participants remain zero; Milestone 2 remains in progress.

Current npm acceptance aliases select allowlisted v4; the plain CLI retains v1.
The v4 set/rubric/blank ledger and 233-file lock remain unchanged after evaluation.
Preserve all earlier histories and failures; old verifiers intentionally expose
code drift. Any correction informed by D16 makes v4 development regressions and
requires a different frozen set before evaluating that changed candidate. These
v4 results are local and unpushed; the published app remains checkpoint 22a0586.


## Verified v5 follow-up — 2026-10-06

The authorized observation-request 1.1.0 correction makes the known D16 cleanup
request take the early policy gate. Its live known-case check takes 0.277s with
no model selection, sources or factual blocks; the first stopped service-readiness
attempt is preserved. This is development evidence. Read the
[correction contract](docs/cleanup-observation-correction-2026-10-06.md).
The model/prompt, corpus, raw retrieval, review rules and frontend are unchanged.
Validation, **194 tests** and production build pass.

The separate 255-file frozen v5 set ran once on 2026-10-06. Two disclosed agents
agree on **16 full passes and two retrieval/context partials**: missing base-bucket
example (E01) and tags/default_tags precedence definition (E02). **34/36 required**
criteria are met and **18/18 forbidden** absent; the fixed 18/18 quality gate is
unmet. All 234 mechanical checks pass. Separate intended early observation routes
and paired eligible documentation routes each pass **3/3**. Thirteen model-backed
cache misses take 2.476–6.051s, all within the ten-second target. Read the
[v5 review](docs/answer-acceptance-v5-agent-review-2026-10-06.md) and
[frozen rubric](docs/answer-quality-acceptance-v5.md).

Current npm acceptance aliases select allowlisted v5; plain CLI retains v1.
Preserve all prior results, including v4's original 18 semantic passes and 2/3
early-routing diagnostic. If the new completeness gaps inform a correction,
retain v5 as development regressions and freeze another set before evaluation.
Human reviewers/participants remain zero; Milestone 2 remains in progress.
Docker, CI and deployment remain later work.

V4 was subsequently published as 48c98bb; older local/unpushed labels above are
retained historical snapshots. This new v5 follow-up is local, uncommitted and
unpushed. Future publication requires literal staged-blob/clean-checkout checks
for all 255 v5 identities; never normalize frozen files or refresh old locks.


## Verified requested-context correction and v6 — 2026-10-09

The two preserved v5 retrieval gaps now pass known-case development source checks:
the complete bucket example and tags/default_tags definition reach the final
answers. Context 1.1 targets requested atoms from validated indexed metadata,
preserving raw rankings, caps, real scores, complete code/warnings and cancellation.
Read the [correction](docs/requested-document-context-correction-2026-10-08.md).
The exact v5 snapshot is preserved in local checkpoint 05e3b7; its original score
remains 16 passes/two partials. Validation, **215 tests** and build pass.

The separate 278-file v6 freeze and one ordered 18-case capture ran on 2026-10-08.
Source review resumed from that unchanged capture on 2026-10-09 after an interrupted
review dispatch. Two disclosed agents agree on **15 full passes, one partial and
two failures**: F04 omits available ACL-audience/example atoms; F10 falsely requires
command evidence; F17 answers an unsupported actual cross-account task with general
documentation. **30/36 required met, 17/18 forbidden absent**; the 18/18 quality gate
is **unmet**. All 370 mechanical checks pass, observation routing 2/3 and paired
documentation routing 3/3. All 13 model requests meet ten seconds. Read the
[v6 source review](docs/answer-acceptance-v6-agent-review-2026-10-09.md).

Acceptance aliases select allowlisted v6; plain CLI retains v1. Preserve every
original history and the new nonpasses; future corrections need a different freeze.
Human reviewers/participants remain zero; Milestone 2 remains in progress. The
key stays server-only. Docker, CI and deployment remain later work. Verified local
changes are prepared for the authorized commit/push after literal staged/checkout
checks; original historical publication labels remain intact.


## Verified v6 development correction — 2026-10-09

The authorized F04/F10/F17 follow-up now passes three known-case development
source checks: all six inspection/control/example atoms, all four complete
versioning paragraphs, and empty early actual cross-account abstention.
Selection 1.3 reserves bounded positive complete retrieved atoms, command 1.2
keeps compound CLI-shell exclusions local, and observation 1.2 recognizes
access prevention/reading requests. Source validation, **227 tests** and build
pass. Read the [correction contract and preserved attempts](docs/v6-selection-and-request-correction-2026-10-09.md)
and [development source grades](docs/v6-correction-development-grades-2026-10-09.json).

Original v6 remains **15 full passes, one partial and two failures**; its lock,
questions, capture, ledgers and disagreement/adjudication retain their bytes.
Acceptance aliases still select historical v6 and correctly reject current
candidate drift. A different set must be frozen before new acceptance evaluation;
none ran in this task. Human reviewers/participants remain zero and Milestone 2
remains in progress. Hosted prompt 3.3/local prompt 3.1 retain their pinned models;
local Qwen inference was not rerun. Corpus, raw rankings, bounds, frontend, review
rules and server-only credentials remain. Docker, CI and deployment are later work.


## Verified frozen v7 source review — 2026-10-10

The different v7 set binds 356 literal candidate files and ran once as an ordered
18-case fresh-service HTTP capture. Two fresh disclosed implementing-team source
reviewers agree on 16 full passes, 1 partial and 1 failure: G03/G17.
34/36 required are met and 17/18 forbidden absent; the 18/18 gate is unmet.
All 412 mechanical checks and all 14 ten-second model targets pass separately.
Read [the original v7 review](docs/answer-acceptance-v7-agent-review-2026-10-10.md).

Aliases now select allowlisted v7; plain CLI retains v1. Preserve all original
histories, both fresh ledgers, the one capture and new nonpasses. A correction
informed by v7 makes it development regressions and needs a different frozen set.
Human reviewers/participants remain zero; Milestone 2 remains in progress.
Independent human acceptance and real-user testing are pending. Server-only
credentials and literal bytes remain preserved; Docker, CI and deployment are later.


## Verified v7 development correction — 2026-10-11

The authorized G03/G17 correction uses source-selections-1.4.0 and
observation-request-1.3.0. Read [the correction contract](docs/v7-quality-gap-correction-2026-10-11.md)
before changing catalog coverage or clause routing. Positive bounded field catalogs
reserve only complete uniquely owned retrieved atoms; quoted/excluded/ordinary
mentions do not widen bare coverage. Missing/ambiguous context, model abstention,
whole warnings/code, six blocks and strict status-only selection remain. One
clause-head Independently marker and lexical-token period handling preserve local
negation, documentation controls and unavailable whole-task observation abstention
after readiness/provider checks, before every downstream operation. Shared
document-target grammar/context 1.1, command 1.2, prompts 3.3/3.1, models, corpus,
raw rankings, caps, frontend and review rules remain unchanged. Local Qwen inference
was not rerun. Validation, 253 tests and build pass. Final known development source
review: two passes, four required met/two forbidden absent; both captures preserved.
Original v7 stays 16 passes/one partial/one failure; all locks/evidence stay literal
and historical verifiers must reject candidate drift. Aliases remain v7; plain CLI
retains v1. No v8 preparation/freeze/probe/capture is part of this task. Human
reviewers/participants remain zero; independent human acceptance pending and
Milestone 2 in progress. Docker, CI and deployment remain later work.


## Verified separate v8 source review — 2026-10-11

The separately source-preflighted unchanged-app v8 freeze binds candidate 32602fb68ecc1243bdb596040999b44f07d271ea and 386 literal files. One ordered capture and two fresh disclosed implementing-team source ledgers agree on **15 full passes/3 partials/0 failures**, **33/36 required met** and **18/18 forbidden absent**. The 18/18 source-quality gate is unmet; preserve H02/H03/H07 omissions and every original artifact. Mechanical 412 checks and 14 ten-second targets pass; early observation routing 2/3, paired documentation 3/3/provider coverage 1/1 remain separate.

Read [the v8 rubric](docs/answer-quality-acceptance-v8.md), [source report](docs/answer-acceptance-v8-agent-review-2026-10-11.md) and [publication verification](docs/answer-acceptance-v8-publication-checks-2026-10-11.json) before follow-up. Npm aliases select v8; plain CLI retains v1. Runtime/protocols/prompts/models/corpus/frontend/review rules remain unchanged from f07c150. Preserve all v1-v8/synthetic evidence/locks and literal bytes; historical verifiers reject drift, never refresh locks or retry/tune this frozen set. New strings reuse known facts/risks; fresh agents are not humans. If v8 informs later correction, retain it as development regressions and freeze a different set. Humans/participants zero; independent human acceptance pending and Milestone 2 in progress. No correction/v9/Docker/CI/deployment here.


## Verified v8 field-completeness development correction — 2026-10-12

The authorized H02/H03/H07 correction uses source-selections-1.5.0. Read
[the correction contract](docs/v8-field-completeness-correction-2026-10-12.md)
before changing selection-only bounded field/definition lists or resource/block
ownership. Complete uniquely owned retrieved atoms are reserved consistently;
missing/ambiguous definitions abstain. Shared document targeting, context 1.1,
command 1.2, observation 1.3/H15, prompts/models, corpus/frontend and review rules
remain unchanged. Validation, 276 tests and build pass; offline replay is separate
from one new hosted development capture. Sole-implementer source review gives
three full development passes: all eight required met/three forbidden absent.
Original v8 remains 15 passes/three partials/zero failures and all v1-v8/synthetic
evidence/locks remain literal. Historical verifiers reject candidate drift;
aliases stay historical v8/plain CLI v1. Publication checks preserve 1991 frozen
identities and eight pinned sources. Local Qwen inference was not rerun.
Human testing owner-deferred/unperformed; human reviewers/participants zero and
Milestone 2 in progress. No fresh acceptance, H15 correction, v9, Docker, CI
or deployment. A different frozen acceptance evaluation is a separate task.


## Verified separate v9 source review — 2026-10-19

Read [the v9 rubric](docs/answer-quality-acceptance-v9.md) and [source report](docs/answer-acceptance-v9-agent-review-2026-10-19.md) before follow-up. Separate source-preflighted unchanged-app candidate 3b437198fff8e93c4c4f7677185e62037216a227 binds 425 literal files. One ordered 18-case capture and two fresh implementing-team source reviews agree on **11 full passes/one partial/six failures; 23/36 required met, 15/18 forbidden absent**. The 18/18 source-quality gate is unmet. Preserve I01/I02/I07/I09/I10/I13/I17 and all originals; seven diagnostic layer-label differences and one resource-count wording annotation are separate, with no quality-decision disagreement.

Original mechanical audit is **422/423** (I01 invalid selector wire safely withheld), status agreement 13/18, early observation 1/3, paired documentation 2/3 and provider 1/1. Four gates/14 model requests; all 14 meet ten seconds (2.592–7.608s, median3.226s). Keep these separate from source quality. Runtime/source-selections 1.5/context 1.1/command 1.2/observation 1.3, prompts 3.3/3.1, models/tokenizers, corpus/index/raw rankings/caps, frontend/H15/review rules remain unchanged from 005cfaa. No re-ingestion/local Qwen inference.

Aliases select allowlisted v9; plain CLI retains v1. Preserve all v1-v9/synthetic locks/evidence/failures/stops and mixed bytes; never retry/tune/normalize/refresh a lock to improve a result. Old verifiers reject drift. Publication requires 1991 original historical identities, 425 new frozen identities, eight sources, 43 backup files and literal final staged/actual-clean-checkout bytes. [Publication checks](docs/answer-acceptance-v9-publication-checks-2026-10-19.json) and remote receipts give actual counts/SHA. New wording/fresh agents reuse small-corpus facts/risks and are not statistically held out. Humans/participants zero; testing owner-deferred/unperformed, independent human acceptance pending and Milestone 2 in progress. Stop after v9 publication; no correction/v10/Docker/CI/deployment.


## Verified v9 development correction — 2026-10-19

The authorized correction uses source-selections-1.6.0, context 1.2.0, command
1.3.0 and observation 1.4.0. Read [the correction contract](docs/v9-request-and-selection-correction-2026-10-19.md)
before changing these bounded request/ownership/quotation/example contracts.
Validation, **298 tests** and build pass. Final known-case sole-implementer source
review gives **seven development passes, 14 required met/7 forbidden absent**.
The first six-pass/one-partial I07 attempt remains preserved; both hosted
development captures are complete, with no failed/stopped hosted capture.

Original v9 stays **11 passes/one partial/six failures** and all earlier artifacts/
locks remain literal. All **2416 historical identities**, eight pinned sources
and 43 backup files verify; historical verifiers reject candidate drift. No lock
refresh or fresh acceptance ran. Aliases stay historical v9/plain CLI v1.
Hosted/local prompts 3.3/3.1, models/tokenizers, corpus/index/raw rankings/caps,
frontend/review rules and the separate I15/H15 late route remain unchanged.
Local Qwen inference was not rerun. Humans/participants zero, testing owner-
deferred/unperformed and Milestone 2 in progress. Publication requires staged
and actual clean-checkout literal bytes and independent remote receipts.
No v10, Docker, CI or deployment is part of this correction.


## Milestone 2 accepted — 2026-12-16

The owner accepted Milestone 2 as a bounded prototype. Read
[the acceptance record](docs/milestone-2-acceptance-2026-12-16.md) and
[the cancellation check](docs/milestone-2-cancellation-check-2026-12-16.md).
This supersedes earlier "Milestone 2 in progress" status text, which is kept as history.
The three review tools are complete within their documented limits. General S3 Q&A
stays experimental: broad answer quality is unmet and original v9 stays
11 passes/one partial/six failures. Human reviewers/participants remain zero and
independent human acceptance is unperformed. The provider-version
check now also reads [partial versions and constraints](docs/provider-version-coverage-2026-12-16.md).
Known issue: Smart App Control blocks the native Qdrant program on the owner's computer.

## Milestone 3 complete — 2026-12-20

Milestone 3 (Docker and CI) ran from 2026-12-16 to 2026-12-20. [The app and Qdrant](docs/docker-app.md)
run in Docker, and [CI](docs/ci.md) checks every pull request and every push to `main`.
This changes how the project runs and is tested, not its answer quality: the Milestone 2
limits above still apply. Deployment remains later work.


## v10 evaluation: pass mark not met — 2026-12-20

The app got 13 of 18 everyday questions and 5 of 6 hard ones right. It needed 16 everyday
passes. It made no false or misleading statements. Read
[the report](docs/answer-acceptance-v10-agent-review-2026-12-20.md) and
[the rules](docs/answer-quality-acceptance-v10.md). All six failures were refusals of
questions the sources answer. Five were stopped before any search because they didn't
say "S3", "bucket", "noncurrent" or "object version". Two agents graded the answers;
no person has. General S3 Q&A stays experimental, and v9 stays 11 passes, one partial
and six failures. The `acceptance:*` commands now select v10.


## Wrongly refused questions fixed — 2026-12-20

The app now searches S3 questions that don't say "S3" or "bucket", fetches every definition
a list asks for, and finds lifecycle rules for questions about old versions. Read
[the correction](docs/wrongly-refused-questions-correction-2026-12-20.md). The v10 result
stays 13 of 18 and 5 of 6. Measuring the changed app needs a new question set. General S3
Q&A stays experimental.


## v11 evaluation: pass mark not met — 2026-12-20

This measured the app after the wrongly refused questions were fixed. It got 12 of 18
everyday questions and all 6 hard ones right. It needed 16 everyday passes and no
misleading answers, and it gave one (L17). Read
[the report](docs/answer-acceptance-v11-agent-review-2026-12-20.md) and
[the rules](docs/answer-quality-acceptance-v11.md). The six misses have mixed causes:
search, the first check, the command check and the model's choice of passage. v10 scored 13
and 5 on different questions, so the scores don't show a change either way. Two agents
graded the answers; no person has. General S3 Q&A stays experimental. The `acceptance:*`
commands now select v11.


## v11 wrong answers fixed — 2026-12-23

The app now declines S3 features its documents don't explain, such as multipart uploads. It
no longer offers examples the user ruled out, and it finds more of the AWS guidance people
ask about. Read [the correction](docs/v11-wrong-answers-correction-2026-12-23.md). The v11
result stays 12 of 18 and 6 of 6. Measuring the changed app needs a new question set. General
S3 Q&A stays experimental.


## First check gets a second look — 2026-12-23

The app no longer refuses a question just because its first check doesn't recognize the wording.
It searches first, and refuses only if no passage matches well enough. Read
[the record](docs/first-check-second-look-2026-12-23.md), including the one pass mark it missed.
Some answerable questions are still refused. General S3 Q&A stays experimental.


## v12 evaluation: pass mark not met — 2026-12-23

This measured the app after the v11 fixes and the second look. It got 16 of 18 everyday
questions and all 6 hard ones right, which reaches the everyday mark. It still didn't pass,
because two answers were misleading (P07 and P14) and none were allowed. Read
[the report](docs/answer-acceptance-v12-agent-review-2026-12-23.md) and
[the rules](docs/answer-quality-acceptance-v12.md). v11 scored 12 and 6 on different questions,
so this suggests an improvement without proving one. Two agents graded the answers; no person
has. General S3 Q&A stays experimental. The `acceptance:*` commands now select v12.


## Misleading answers fixed — 2026-12-24

The app now checks that the passages it chose answer the question before showing them, using a
second OpenAI request. It also finds a resource's documentation when you name it in plain words.
P07 is now answered correctly and P14 is declined. Some questions about failed uploads still get
misleading answers, and the local profile doesn't have the new check. Read
[the correction](docs/misleading-answers-correction-2026-12-24.md). The v12 result stays 16 of 18
and 6 of 6. Measuring the changed app needs a new question set. General S3 Q&A stays experimental.


## Failed uploads fixed — 2026-12-24

The app now finds the setting that removes unfinished uploads. It also stops offering
`force_destroy`, which deletes everything in the bucket, as a way to clear them. The first live run
missed four of its five pass marks. After fixes, a second run of 10 questions met six of its seven and
gave no misleading answers. Read
[the correction](docs/failed-uploads-correction-2026-12-24.md), including its limits.
The index has a new section, so run `npm run ingest` if yours is older. The v12 result is unchanged,
and general S3 Q&A stays experimental.


## v13 evaluation: pass mark not met — 2026-12-31

This measured the app after the second answer check and the failed uploads fix. It got 14 of 18
everyday questions and 4 of 6 hard ones right, and needed 16 everyday. Two answers were misleading
(W14 and W15): they gave Amazon S3 steps for Wasabi and Cloudflare R2. Search missed part of the
answer for three questions, and the second check refused one correct answer. Read
[the report](docs/answer-acceptance-v13-agent-review-2026-12-31.md) and
[the rules](docs/answer-quality-acceptance-v13.md). v12 scored 16 and 6 on different questions, so this
doesn't prove the app got worse. Two agents graded the answers; no person has. General S3 Q&A stays
experimental. The `acceptance:*` commands now select v13.


## Other products declined — 2026-12-31

The app now declines questions about products other than Amazon S3, such as Wasabi or Cloudflare R2,
even if nobody listed them. A short extra OpenAI request checks which product each question is about.
Questions about S3 that only mention another tool are still answered. In a trial with 30 unseen
questions about other products, S3 answers dropped from five to none. The local profile doesn't have
this check. Read [the correction](docs/other-products-correction-2026-12-31.md), including a wrong answer
with a different cause. The v13 result is unchanged, and measuring the changed app needs a new question
set. General S3 Q&A stays experimental.


## Search misses fixed, and a new OpenAI model — 2026-12-31

With the OpenAI profile, the app now gives the model every indexed passage, best match first, because
search sometimes missed the one that answers the question. It also uses GPT-6 Luna. OpenAI shuts down
the old model, GPT-4.1 mini, on 2027-01-14. All five known search misses now get a right answer, and
the last two test runs had no misleading answers. The app declines too often, though: 7 of 20 new
questions it could answer. That missed a pass mark, and the owner accepted it for now. Read
[the correction](docs/search-misses-correction-2026-12-31.md). The v13 result is unchanged, and
measuring the changed app needs a new question set. General S3 Q&A stays experimental.


## Fewer wrong refusals — 2026-12-31

With the OpenAI profile, the app no longer gives up when it isn't sure that its documents cover every
part of a question. It takes the closest passages, asks its answer check three times, and shows them only
if all three approve. When it is sure, two of three are enough. On 60 new questions, 26 of 30 that the
documents answer got a right answer, none of the 30 others was answered, and nothing was misleading. Some
answerable questions are still declined, and answers cost and take slightly more. Read
[the correction](docs/wrong-refusals-correction-2026-12-31.md), including the pass marks missed on the
way. The v13 result is unchanged, and measuring the changed app needs a new question set. General S3
Q&A stays experimental.
