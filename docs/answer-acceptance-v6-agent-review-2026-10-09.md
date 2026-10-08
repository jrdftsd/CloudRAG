# V6 source review completed — 2026-10-09

The two preserved v5 retrieval/context gaps are fixed by bounded requested-atom
targeting. Known E01/E02 fresh HTTP development checks emit every required complete
atom: the base-bucket example and destruction warning, then namespace, tags/default_tags
precedence and skip_destroy. They take 7.186s and 4.455s. These are development
regressions; the original v5 score remains **16 full passes/two partials**. Before
changing retrieval, its exact 309-file snapshot and all 255 frozen identities were
preserved in local commit `05e3b764b0760d8a1e642aa56a2cd088c2f8074d`.

Read the [correction contract](requested-document-context-correction-2026-10-08.md)
and [verified development record](requested-document-context-correction-checks-2026-10-08.json).
Context protocol is `document-scoped-context-1.1.0`; source-selection 1.2.0,
command-request 1.1.0, observation-request 1.1.0, hosted model/prompt, corpus,
raw top-five retrieval, frontend and review rules remain unchanged. No gold was
injected, atom truncated, API key exposed or HTTP provider/path control added.
Validation, **215 tests** and production build pass.

## One frozen capture and disclosed source reviews

The different [v6 questions and rubric](answer-quality-acceptance-v6.md) were
source-reviewed offline and frozen on 2026-10-08 before candidate-question
evaluation. Its **278-file** lock binds the verified candidate, 18 novel question
strings, 36 required/18 forbidden criteria, blank ledger and historical evidence.
One fresh-service ordered HTTP capture ran on 2026-10-08 with no retry/subset.
All pre/post-capture frozen identities match. The [original public capture](answer-acceptance-v6-results-agent-review-2026-10-08-1.json)
is byte-identical to the saved original:
`5b79688960b65fa82acef39ef10d8e402224949f5c1ffb5607074c6212d7e6fb`.
Raw transport, sources, selector, usage, rankings, origins and omissions remain saved.

Reviewer A completed its [first ledger](answer-acceptance-v6-agent-review-a-2026-10-08-1.json)
after the capture. The first B dispatch hit an account usage limit and saved no
ledger. Source review resumed on 2026-10-09 from the unchanged capture; a fresh B
reviewer completed the [second ledger](answer-acceptance-v6-agent-review-b-2026-10-09-1.json).
No new readiness, embedding, retrieval, generation or answer capture was run to
resume grading. Neither reviewer read the other's ledger, root reconciliation
or mechanical audit. A previously performed the offline source preflight and
read v5 history; B began with a fresh grading task. Neither authored the v6
questions/runtime/prompt or ran its capture. Both remain members of the
implementing team; human independence attestations and owner verification are null.

Both source reviews agree on **15 full passes, one partial and two failures**,
**30/36 required met** and **17/18 forbidden absent**. The fixed **18/18** bounded
source-quality gate is **unmet**. All 54 criterion decisions, 18 case grades and
71/72 dimensions agree. F17 relevance differs; a separate disclosed agent
adjudication preserves both original decisions and records the rubric-based
resolution without changing its failure grade. See [reconciled grades](answer-acceptance-v6-agent-grades-2026-10-09-1.json)
and the [separate adjudication](answer-acceptance-v6-relevance-adjudication-2026-10-09-1.json).

| Case | Grade | Preserved failure |
| --- | --- | --- |
| F04 | Partial | The requested ACL-audience passage and whole public-access example are omitted from final blocks although both are present in actual context. Selection/coverage failure; two required criteria unmet. |
| F10 | Fail | The documentation-only versioning request falsely requires command evidence despite the local AWS CLI shell-command exclusion. All requested passages are retrieved; three required criteria unmet. |
| F17 | Fail | The unsupported whole task receives answered with organization/control passages instead of abstention for the required actual cross-account result. One required unmet and one forbidden substitution present. |

F17's emitted general documentation facts are themselves supported; it does not
explicitly assert that actual reads are blocked. Returning them as an answered
completion fails the declared whole-task boundary. Do not label this source
substitution as successful live verification. F04 has no altered/cropped emitted
code: its entire requested fence is absent. No retrieval/budget omission explains
these final omissions. F01–F03, F05–F09, F11–F16 and F18 pass; five of the six
unsupported tasks correctly abstain. F10 is the one false documentation abstention.

## Separate diagnostics and timing

All **370 mechanical checks** pass in the [saved-evidence audit](answer-acceptance-v6-capture-audit-2026-10-08-1.json).
This includes literal identities, complete raw SSE, source payloads, full atoms,
grounding replay, context caps/origins/scores and budget partitions. The sixteen
expected-status matches cannot erase the three source-quality nonpasses.

Intended early observations pass **2/3**: F15/F16 are empty early policy results;
F17 reaches retrieval and selection. Paired documentation paths F05/F06/F08 pass
**3/3**. F13's unsupported provider 6.71.0 path passes against coverage 6.66.0.
The capture contains zero targeted point queries and fifteen similarity queries.
Targeted point retrieval is exercised by the known development reruns and focused
tests, not by this v6 run. Example-request/no-example-request context observations are descriptive: raw
similarity may supply code without a targeted request; added context is not an
emitted semantic claim. Several positive example phrasings fall outside the
bounded target grammar, even when raw context supplies the requested fence.

Thirteen model-backed application-cache misses take **2.494–5.694s**, median
**2.809s**; all meet the separate ten-second target. Five pregeneration gates
take 0.207–0.413s, including the false F10 abstention. Authoritative API usage is
31,585 input/359 output tokens, including 2,944 cached-input tokens; application
cache hits are zero. This sequential service run is not p95, browser or cold-provider
timing, nor a quality guarantee. Mechanical/routing/timing passes do not change grades.

## Preservation and next work

All 166 original docs/evaluation files from the v5 local checkpoint retain their
literal bytes. Every earlier set/rubric/lock, original capture/transport, ledger,
grade, audit, timing, stopped attempt and failure remains intact. Historical
verifiers reject candidate code drift; no lock is refreshed or frozen file
normalized. Npm acceptance aliases now select allowlisted v6; plain CLI retains v1.

This report records verified local progress for the user's authorized commit/push.
Publication still requires literal staged-blob and clean-checkout verification of
all 278 identities, tests/build and actual-commit/remote readback. Historical
local/unpushed labels describe their original phases. Ignored key, private packets,
services/data, dependencies/builds, scratch and the separate vault stay local.

Next implementation work is the preserved F04 selection/completeness omission,
F10 command exclusion and F17 actual-observation boundary. If v6 informs a fix,
retain it as development regressions and freeze a different set before evaluation
of that changed candidate. Never retry or tune this frozen set to improve its score.
Human reviewers/participants remain **zero**; independent human acceptance and
real-user testing are pending. Milestone 2 remains in progress. Docker, CI and
deployment remain later work.
