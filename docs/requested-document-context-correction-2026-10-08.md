# Requested document context correction

The user authorized fixing the preserved v5 E01/E02 retrieval gaps and committing
and pushing verified changes. The original v5 capture and both source ledgers
remain **16 full passes and two retrieval/context partials**. The complete
base-bucket example and tags/default_tags definition were outside the bounded
similarity supplement. Those observations now serve as development regressions
for this changed candidate. They cannot improve the original score.

Before editing retrieval, the exact v5 snapshot was preserved in local commit
`05e3b764b0760d8a1e642aa56a2cd088c2f8074d`. Its 309 public files and all 255 frozen
identities match staged blobs and a clean actual-commit checkout. See the
[v5 checkpoint record](answer-acceptance-v5-publication-2026-10-08.md).

## Bounded targeting contract

`document-scoped-context-1.1.0` adds requested-atom targeting before the existing
named-document similarity supplement. The catalog is derived exclusively from
the registered chunks validated by ready-corpus verification. An explicitly
named document remains necessary. It supplies owning point IDs and atom metadata;
answer content must still be retrieved from Qdrant and validated against the
exact registered payload. No gold sections, evaluation IDs or expected facts are
injected into retrieval or generation.

Field requests reuse source-selection 1.2.0's existing complete catalog/list
recognition. Ordinary noun phrases cannot expand coverage. Example requests use
positive bounded code/example wording and registered headings containing complete
fenced examples. A general request qualified as complete, original, registered or
source can target an unambiguous registered example in its named document; a
specifically requested title must match registered metadata. Quoted, excluded
and attributed incidental wording is data rather than a positive example request.
Ambiguous registered examples and incomplete registered atoms remain visible in
diagnostics. Unmatched wording cannot select a substitute example.

Targeted queries use the original question vector, ready embedding fingerprint,
owning document and bounded point-ID filter. Returned points retain real scores.
Missing, duplicate, unexpected or changed targeted payloads fail visibly. An atom
must be whole in a registered point; targeting does not reconstruct split prose
or manufacture missing material.

Requested atoms take priority over similarity additions. Existing limits remain:
two named documents, three supplemental points per document, four new points
overall and at most nine unique candidate points. Requested targets consume those
limits before the remaining similarity query. Raw top-five rankings stay intact;
duplicates retain the original raw object and score. Cancellation propagates
through every query and is checked before releasing context.

Diagnostics disclose target requests and catalog matches, query rankings,
duplicate origins, actual additions, unmatched/ambiguous requests and document,
point and input-budget omissions. Whole-chunk input budgeting, six final blocks,
complete warnings/code, source-only selections, abstention and citation checks
remain enforced. A targeted point does not guarantee that the selector emits its
requested atom; semantic completeness is graded separately.

Only this context protocol changes. Source-selection 1.2.0, command-request 1.1.0,
observation-request 1.1.0, hosted model/prompt, corpus, raw retrieval baseline,
frontend and three deterministic review rules remain unchanged. The new context
protocol participates in existing cache identity. HTTP input cannot supply a
provider, profile, point-ID catalog, runtime or file path. The ignored API key
stays server-side, and hosted usage remains visible without silent fallback.

## Verification and evaluation boundaries

Meaningful tests cover distant requested fields/examples, multiple documents,
ordinary and excluded wording, exact payloads, raw-score preservation, caps,
cancellation and complete atoms. Real Ollama embeddings and Qdrant retrieval are
used for the two known development regressions. Their saved HTTP/selection
evidence and source grades are separate from the original v5 capture.

The [correction verification record](requested-document-context-correction-checks-2026-10-08.json)
records the final tests, reviews, literal-byte preservation and development
results. Preserve every earlier set/rubric/lock, capture/transport, ledger, grade,
audit, timing, stopped attempt and historical failure. Historical verifiers must
reject candidate code drift; never refresh those locks to hide it.

A different [v6 set and rubric](answer-quality-acceptance-v6.md) must be frozen
before any candidate-question probe or evaluation. Freeze once, capture once in
order, and use two disclosed agent source reviews. Never tune or retry that
frozen set against its outputs. Source grades remain separate from mechanical,
routing, provenance and timing checks. Human reviewers/participants remain zero;
independent human acceptance is pending and Milestone 2 remains in progress.
Docker, CI and deployment remain later work.
