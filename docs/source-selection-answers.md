# Source-selection answer correction

2026-10-01, Day 2, Milestone 2. This follow-up addresses the observed ACL
contradiction and incomplete field answers. General answers now present selected
documentation passages instead of model-written factual paraphrases. The three
deterministic review forms retain their existing contracts.

## Runtime contract

The model returns only `{ "status": "answered", "selections": ["C1.P2"] }`
or an abstention with an empty selection list. A strict schema permits actual
passage IDs from the current prompt, rejects duplicate/unknown IDs and additional
properties, and allows at most six selections. These temporary IDs do not replace
stable evidence labels or point IDs.

The Markdown parser supplies whole prose paragraphs, argument list items and
complete fenced code. The server copies the selected unit, adds its source
heading, and attaches that complete unit as its verbatim citation quote. It no
longer chooses a 300-character excerpt by word overlap. Prose display removes
Markdown link destinations and replaces bare URLs with a source-link label;
the inspected citation quote retains the original bytes. Code is copied intact.
Oversized units above 3,800 characters or malformed fences fail visibly instead
of being cut. The public answer schema remains unchanged (six blocks, text and
quotes limited to 4,000 characters) and is validated before streaming.

After an answered selection, a bounded coverage step derives Terraform field
definitions from the retrieved argument bullets. An explicitly named underscore
identifier, backticked name, or dotted path in the question includes its full
definition if present. Where duplicate names exist, an explicitly non-deprecated
definition is preferred; otherwise the first retrieved definition is used.
Selected field dependencies mentioned by exact backticked name are retained.
Unrelated selected field definitions and generic argument-list introductions
are removed; selected non-field warnings and code remain. More than six resulting
blocks produces abstention. Missing definitions are never invented, and a model
abstention is never promoted to an answer.

This is bounded name recognition, not complete semantic interpretation. Names
inside quoted question text can also match. Equal field names in different blocks
are not fully disambiguated; bare natural-language descriptions may not match.
The model still decides relevance, warning selection, code selection and whether
the request has enough evidence. Whole paragraphs can contain extra background:
N04 retains SOAP context contiguous with the requested version-storage explanation.
Source copying prevents free paraphrase contradictions but does not guarantee a
complete or relevant answer, correct deployed-state assessment, or current advice
beyond the pinned corpus.

The UI labels results **Selected source passages** and asks readers to check that
the passages cover all parts of their question. Exact source inspection remains
available. Existing scope, command-evidence and provider-version gates remain.

## Identity and cache

Prompt version is `3.0.0`; answer protocol is `source-selections-1.1.0` and appears
in result diagnostics. The cache key includes the selection protocol and system
prompt, so earlier paraphrases and protocol-1.0 selections cannot be reused as
final answers. Qwen 7B digest, tokenizer, 4,096-token context, 800-output-token
budget and runtime/local token parity checks are unchanged. Whole context chunks
are omitted when needed to fit the budget; omitted IDs remain visible.

Raw top-five retrieval, eight pinned documents, fifteen evidence labels,
twenty-four indexed chunks and the original fifteen-question retrieval benchmark
remain unchanged. Vendored bytes continue to pass their SHA-256 checks.

## Development evidence

The initial [twelve-case report](answer-quality-review.md) and failed observations
are preserved. The four semantic/completeness regressions Q01–Q04 were rerun under
protocol 1.0: KMS meanings and outer nesting, the ACL negative, existing-policy
behavior, and both retention field meanings now meet their declared criteria.
The remaining original eight cases were also captured and source-reviewed.

An [additional eight-case set](../evaluation/answer-quality-followup-cases.json)
was frozen before protocol-1.0 execution. It yielded **six full passes, one partial
answer and one failure**, despite 8/8 expected-status agreement. N05 omitted the
current-expiration definition; N08 omitted the requested public-policy restriction.
The [failed observations](answer-quality-results-source-selection-new.json) remain
unchanged. These cases became development regressions when used for the coverage
correction; they are no longer an unseen acceptance set.

The final postprocessor was checked against all twenty recorded selections in
[source-selection-replay.json](source-selection-replay.json). Exact selection IDs
were reconstructed only where the recorded quote matched a complete available
passage. Public grounding/schema validation passed. Manual source comparison
meets the declared factual criteria for these twenty replayed results. This is a
**deterministic replay**, not twenty new final-model inference requests.

[Two final live reruns](answer-quality-results-source-selection-coverage-live.json)
confirm N05 and N08 with protocol 1.1, complete field definitions and unchanged
retrieval. They took 3.48 and 5.32 seconds, with only 0.14/0.13 seconds of input
evaluation because of warm prompt reuse. These service-cache misses are not
representative cold/new-question latency and do not establish the ten-second target.

Four more [transfer questions](../evaluation/source-selection-final-cases.json)
were frozen after the final implementation and before execution. Their observations
and separate source grades are linked in [source-selection-grades.json](source-selection-grades.json).
Results: three full passes and one partial result against the frozen criteria.
T02 correctly gives optionality and both MFA-delete values, but omits the extra
action-scope criterion and includes an unrelated versioning warning. That criterion
goes beyond the question's explicit values/optionality request; it is retained and
reported rather than changing the frozen scoring after observing the answer.
No material source contradiction was observed in these four results. New-question
service latency was **28.5–41.9 seconds** (36.0-second median), with uncontrolled
warm-prefix reuse. The ten-second fresh-answer target remains unmet.
The implementing agent authors and grades all sets; independent human acceptance
and real participant testing remain pending (zero participants).

`npm run validate`, **90 tests**, and `npm run build` pass. Tests cover the strict
selection wire format, complete negations and long warnings, indivisible code,
visible oversize errors, named-field coverage, retained dependencies and abstention.
These tests verify contracts, not broad semantic quality.

After restarting the verified local server, browser inspection confirms the full
correct ACL negative, citation quote, pinned revision and official-source link.
That request took 36.6 seconds; its cached repeat retained the corrected passage
and displayed 0.2 seconds. See [browser check](source-selection-browser-check.json).

## Repeat checks and next work

Use a new run label; existing reports cannot be overwritten:

```powershell
npm run evaluate:quality -- another-original-run
npm run evaluate:quality -- --followup another-followup-run
npm run evaluate:quality -- --final another-transfer-run
node backend/scripts/replaySourceSelections.js
```

Capture success and expected-status agreement are not quality acceptance. Compare
every answer with its complete selected sources and the frozen required points.
Keep regression results separate from independently reviewed acceptance and
new-question latency. Faster inference hardware or a hosted provider remains a
separate decision; neither has been configured here. Milestone 2 stays in progress.

## Subsequent explicit field correction, 2026-10-03

The subsequently activated hosted app keeps model/prompt 3.1.0 and now uses
`source-selections-1.2.0`. Read the
[selected-field correction](selected-field-coverage-correction-2026-10-03.md)
for the bounded catalog/list syntax and offline A03 development replay. Bare
field requests survive filtering without treating ordinary noun phrases as
argument requests. Complete code/warnings, retrieved-only definitions,
abstention and six-block bounds remain. V1's original partial is preserved;
[v2's separately frozen rubric](answer-quality-acceptance-v2.md) governs the new
candidate evaluation. Human acceptance and real-user testing remain pending.

## Subsequent answer context and command correction, 2026-10-04

The [answer-context correction](answer-context-correction-2026-10-04.md) handles
immediate negated command phrases and retrieves bounded extra chunks from explicit
named indexed documents. It preserves selection protocol 1.2.0, complete source
atoms, six-block bounds, raw retrieval ranking, pinned sources and hosted prompt.
V2's two retrieval partials and false command-gate abstention remain in its original
report; the new live regression check is separate. The [v3 frozen rubric](answer-quality-acceptance-v3.md)
governs evaluation of this changed candidate, without human acceptance claims.
