# Frozen v3 capture and disclosed agent source review

Reviewed on 2026-10-04. Two separate agent ledgers agree on **18 full passes**:
all 34 required criteria met, all 18 forbidden criteria absent, and all 72
status/support/provenance/relevance dimensions passing. The predeclared 18/18
bounded agent quality gate is met. Independent human acceptance and real-user
testing remain pending: **zero human reviewers and zero participants**.
Milestone 2 remains in progress.

## Candidate and preparation

The user authorized correcting v2's command-negation failure and missing requested
evidence, development regressions, then a fresh freeze/capture and agent review.
Read the [correction contract](answer-context-correction-2026-10-04.md).
Immediate command exclusions are local; an independent affirmative command still
requires executable evidence. Answer-only document queries supplement explicitly
named registered documents using the same query vector, capped at two documents,
three results per document and four new points. Raw top-five rankings remain
separately visible; the measured Milestone 1 baseline and limitation are retained.
Whole warnings/code, six final blocks, provider coverage, cancellation and the
server-only key/input boundary remain.

The same B04/B10/B11 questions passed a separate live
[development check](answer-context-development-regressions-2026-10-04.json).
That is known-failure regression evidence. V2 retains its original **15 passes,
two partials and one failure**, v1 its **17 passes and one partial**, and hosted
development its **23 passes and one MFA-detail partial**. Original billing,
nesting, protocol failures and all saved observations remain. No historical lock
was refreshed; current-code drift is explicit.

V3's [questions](../evaluation/answer-acceptance-v3.json),
[rubric](answer-quality-acceptance-v3.md), blank ledger and
[99-file freeze](../evaluation/answer-acceptance-v3.lock.json) were fixed before
any v3 inference. The set has 18 new strings, 12 answerable/six abstentions and
52 criteria; 14 registered gold sections are reviewer-only. Pre-freeze source
review clarified C04 to explicitly request both bucket and prefix limits, without
changing its criteria. Metadata/novelty/atom checks passed. The
[preparation record](answer-quality-acceptance-v3-preparation-2026-10-04.json)
also records source validation, **135 passing tests** and production build.

Identity remains OpenAI gpt-4.1-mini-2025-04-14, hosted prompt 3.1.0 and
source-selections-1.2.0, adding document-scoped-context-1.0.0 and
command-request-1.0.0. Corpus bytes, evidence registry, chunking, Nomic model
digest and dataset identity are unchanged. Set SHA-256:
`209ab5094e3f251da3664d830e8a1f205dc8178ddb3a33f1f25a0be580444fe4`; freeze SHA-256:
`abec9f6a4d4e6c158b6223993c7d6dbb342a09b8298c72b04d74929cebb6b0da`.

## Capture and source decisions

One fresh service captured all 18 once in frozen order. There was no subset,
retry, fallback, prompt change, corpus expansion, gold injection or post-capture
tuning. Capture SHA-256: `e272d11e65d6433f784cec2dd52e90bcfa233427bea4f7598058a8180241d85a`.
Raw records remain under
`evaluation/results/acceptance-v3-agent-review-2026-10-04-1/`; the
[public capture copy](answer-acceptance-v3-results-agent-review-2026-10-04-1.json)
preserves full sources, selectors, diagnostics, answers, cache and usage.

C01 now includes the dedicated required bucket definition and region default
from supplemental C3, while retaining the full skip_destroy state/retention
definition. C02 includes both read selection and zone-storage facts in raw C1;
its uncited extra chunk is not evidence of a causal improvement. C03 gives all
four API-operation names, wildcard meanings and ACL audiences despite negated
shell wording. C14's separate affirmative AWS CLI request correctly abstains.

C04/C10 include complete base-bucket catalog definitions. C05/C06/C07 preserve
complete encryption/versioning/public-access examples and definitions; C06 keeps
the full Disabled warning. C08 distinguishes current lifetime, noncurrent age
and retained count. C09 preserves the entire upstream lifecycle fence. C11/C12
retain recovery/cost or resilience facts plus the full migration warning.
Six required abstentions emit no factual answer blocks: unsupported provider
comparison, absent executable syntax, unobserved inventory/dates, absent complete
Object Lock/IAM setup, mixed DynamoDB scope and unregistered write-delay advice.
C13 has no sources or model usage before the provider gate. C18 abstains at the
missing-AWS-guidance gate; this does not demonstrate a model-level boundary test.

[Reviewer A](answer-acceptance-v3-agent-review-a-2026-10-04-1.json) implemented
the v3 workflow and reviewed draft source criteria. [Reviewer B](answer-acceptance-v3-agent-review-b-2026-10-04-1.json)
implemented context routing and authored the questions/rubric. Both read prior
failures and retained continuous context; neither viewed the other's ledger.
They checked each frozen criterion, complete emitted/cited text and registered
gold separately. Root integrated runtime retrieval changes, inspected final
answers and verified bindings/rationales/agreement. Authoring and implementation
relationships are disclosed; no human independence attestation is filled.
The [reconciled grades](answer-acceptance-v3-agent-grades-2026-10-04-1.json)
bind both original ledgers to the exact capture and retain their rationales.

## Mechanical integrity and timing

The separate [audit](answer-acceptance-v3-capture-audit-2026-10-04-1.json) passes
**54/54 mechanical checks**: 99 frozen snapshots, eight source hashes, 14 full gold
sections, 24 regenerated chunks, 18 case bindings, 86 saved sources, 80 original
ranking entries, 30 supplemental-query entries, 38 exact complete citations and
four complete code fences. Saved context/budget routes replay in 16 cases,
selectors/grounding in 14, and gates in four. Original v1/v2 raw/public hashes,
snapshots, locks and failures remain intact. The command-gate implementer performed
this offline audit; it adds no inference or semantic grades. Supplied similarity
scores were preserved, not recomputed.

Twelve supplemental queries add six points across the run, with at most seven
selected sources in a case and no input-budget omission. These bounds and lexical
routing can miss other documents/chunks; this is not complete semantic retrieval.
Future changed candidates require another freeze before their acceptance run.

Fourteen model-backed application-cache misses (12 answers/two abstentions) take
**2.259–4.479s**, median **2.577s**.
All meet the ten-second target in this run; answer-only median is
2.647s. Four pre-generation gates are
separate. API usage is 34,876
input/344 output tokens; app-cache hits and reported
provider cached tokens are zero. One sequential sample per question establishes
neither p95 nor browser/cold-provider latency or a future guarantee.

The [local app readiness record](answer-context-app-readiness-2026-10-04.json)
verifies the hosted provider, served source/ranking labels and rejection of HTTP
profile/path input, without another answer. Provider/data/cost notices remain;
the ignored API key is loaded only server-side and frontend code has no key or
environment access. No Docker, CI, deployment, commit or push was added.

This small set reuses the pinned corpus, facts and risk families, with questions
and grades from the implementing team. New strings and different-set scores do
not establish a statistically held-out test or a controlled accuracy comparison.
The bounded automated gate passes; broader representative evaluation, independent
human source review and actual participant task feedback remain open.
