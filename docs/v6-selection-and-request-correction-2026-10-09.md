# V6 selection and request-policy development correction

The authorized follow-up from main `72d94d5593229b72258af2c2ce7f4dd8817c9d31`
corrects the preserved F04 completeness, F10 command exclusion and F17 whole-task
observation failures. The final three known-case development responses pass an
implementer source review: six required criteria met and three forbidden absent.
These are informed development regressions, not a new acceptance score.
Original v6 remains **15 full passes, one partial and two failures**. Every original
question, rubric, lock, capture, ledger, disagreement and adjudication is preserved.
Human reviewers/participants remain zero; Milestone 2 remains in progress.

## Source-selection 1.3.0

The existing retrieved-only named-field grammar now also filters the offered
selection catalog before inference. Explicit underscore/backtick/dotted fields
and bounded bare field lists retain their complete definitions. Ordinary noun
phrases still cannot expand field coverage. Unrequested sibling definitions and
argument-list introductions cannot consume selection slots. IDs remain stable;
full retrieved source content, raw rankings and all non-field warnings/code remain
inspectable. AWS prose is not treated as a Terraform argument definition.

Requested field definitions become server-reserved complete atoms. Selected exact
field dependencies retain the prior behavior. Two additional bounded grammars
reserve retrieved complete atoms; neither reads evaluation criteria or gold:

- A positive show/copy/reproduce/give/provide/include/return request for an
  entire/complete/original/registered/source example, code or fence must own an
  explicitly named retrieved Terraform resource. The request contains its actual
  resource alias, or uses `for this/that Terraform resource` resolved to the nearest
  preceding explicit alias. A single unique fenced example under an indexed
  example heading is required. Distinct examples are ambiguous; absent examples
  are missing. Quoted or locally excluded requests reserve no example. General
  descriptions and unsupported ownership wording remain selector decisions.
- Positive give/provide/include/return/copy/show/describe/explain/define/list
  inspection requests can reserve AWS prose for a `complete/entire API sequence`
  or operations, `read/write/full-access ACL audiences`, or an explicit slash-paired
  property/term request anchored by a JSON property actually present in context.
  API candidates mention API operations and multiple backticked operation names;
  ACL candidates contain the requested read/write/full-access/ACL wording. A paired
  property candidate contains both named terms. One unique whole retrieved atom
  must match. Missing/ambiguous matches withhold an answered draft; duplicate
  identical atoms count once. Quoted/local negative wording and ordinary general
  API/ACL prose requests do not trigger this grammar. This is bounded lexical
  matching, not a general relevance/completeness classifier.

All content comes from the actual validated ready indexed points that survived
whole-chunk input budgeting. The correction adds no source, point, query or fact.
It does not reconstruct split source atoms or pick a substitute for an ambiguous
example. Six final blocks and existing complete-passage/code size limits remain.

The prompt separates `serverIncludedPassages` from remaining offered passages and
reports the remaining `selectionLimit`. Reserved passages are candidates, not
released factual claims. The model must still decide whether the **whole task**
is answerable; its abstention never becomes an answer. After an answered decision,
the server merges reserved and selected IDs without duplicates and validates
complete copying/citations before streaming. More than six resulting atoms
abstains. When at least six slots are reserved, the strict wire schema asks only
for `status`; an answered status expands to the reserved atoms and an abstained
status expands to no blocks. No additional wire property is permitted. This avoids
the observed zero-selection-array output-limit failure without raising output caps.
The public answer schema remains unchanged.

Diagnostics expose reserved passage IDs, excluded field/introduction IDs and
unresolved requested passages. Full source cards and raw top-five scores remain
unchanged. Hosted prompt is **3.3.0**; the local prompt is **3.1.0** to describe the
same new wire contract. Pinned GPT-4.1 mini and Qwen model/tokenizer identities are
unchanged. Real local Qwen inference was not run in this follow-up. Both providers
use the same server schema/coverage logic; hosted usage remains authoritative and
local exact token counting/parity enforcement remains. Cache identity includes
the changed protocol, profile and actual prompt.

## Command-request 1.2.0 and observation-request 1.2.0

`AWS CLI shell command` is one compound command mention, as is the corresponding
Terraform or generic CLI shell wording. Immediate and bounded coordinated noun
exclusions apply to that complete mention. A separate positive executable request
still requires its own matching command evidence; not-only/ambiguous wording
remains conservative. Existing list bounds are unchanged.

The observation predicate adds `prevent/prevents` and `reading/writing/uploading`
to the existing permission syntax. Recognized positive verification of owned or
named S3 access is a whole unsupported task, including a source-supported opening
subtask. Desired restrictions, bucket names and inherited-management documentation
are not actual observations. Local negative heads, documented conditions,
explicitly analyzed quotations and independent positive requests remain distinct.
This remains a bounded lexical gate, not universal intent recognition.

Ready corpus/manifest verification and explicit provider coverage **6.66.0 only**
precede the observation gate. Its empty `requestPolicy` response precedes cache,
embedding, retrieval and generation, and contains no incomplete retrieval debug.
Cancellation, collection locking, complete buffered SSE, sanitized errors and
trusted startup/HTTP boundaries remain. Credentials stay ignored/server-only.
Document-context 1.1.0, corpus, raw top five, supplementation caps, frontend and
deterministic review rules are unchanged. Docker, CI and deployment remain later work.

## Preserved attempts and verified development evidence

Every attempt used a distinct create-only development label; none reevaluated or
regraded frozen v6. Earlier failed candidates and their transport remain visible:

| Run | Preserved result |
| --- | --- |
| 1 | Stopped at readiness before any case because local services were stopped. Existing Ollama/Qdrant were started without ingestion. |
| 2 | General hosted prompt correction: F04 still omits API sequence/example; F10 and F17 pass development review. |
| 3 | Preselection field filtering: F04 omits example; F10/F17 pass. |
| 4 | Example reservation: F04 omits API sequence; F10/F17 pass. |
| 5 | Inspection reservation: generation error on F04; zero completed cases, no quality grade. |
| 6 | Diagnostic capture: F04 reaches the unchanged 800-token output limit; zero completed cases. A separate minimal zero-array schema probe succeeds, so this is not a blanket API schema incompatibility claim. |
| 7 | Status-only wire for fully reserved atoms: all three known development regressions pass. |

The [final capture](v6-correction-development-regressions-2026-10-09-7.json)
has SHA-256 `7554a13542e4c8e77255ec73eade943aee94c08e3eac908f7767941d5c969c9f`.
F04 emits the two requested fields, API inventory/inspection sequence, ACL
audiences, wildcard meanings and whole original fence in six blocks (3.389s).
F10 emits all four complete versioning/charging paragraphs including the
contiguous SOAP Note (2.901s). F17 emits empty early abstention (0.170s).
Authoritative final API usage totals 4,814 input/36 output tokens, zero cached input;
there are no application-cache hits. These sequential samples are not p95 or
browser/latency guarantees. Prior failed attempts incurred separate usage.

The [development source grades](v6-correction-development-grades-2026-10-09.json)
disclose that the implementer authored code/capture and is the sole source reviewer.
No independent agent or human acceptance is claimed. Schema/provenance/status
checks remain separate from semantic source review. The capture binds stable
runtime/profile bytes; one subsequent test-only addition checks the complete
status-only service path and preservation of model abstention.

`npm run validate`, **227 tests**, and production build pass. Tests cover the
preserved original bytes, complete atoms, positive/negative/quoted/ambiguous
coverage controls, stable IDs, strict status-only wire, six-block overflow,
command families, actual-observation controls, early zero-operation gates,
readiness/provider precedence, cancellation, cache isolation and terminal HTTP SSE.
No chunker/corpus change or reingestion was made.

Npm acceptance aliases still select historical v6; plain CLI retains v1. Historical
verifiers must reject current candidate drift; never refresh their locks. Before
new acceptance evaluation, freeze a **different** set binding selection 1.3,
command-request 1.2, observation-request 1.2 and both changed prompts. No new set
or acceptance evaluation was run here. Independent human acceptance and real-user
testing remain pending with zero participants.
