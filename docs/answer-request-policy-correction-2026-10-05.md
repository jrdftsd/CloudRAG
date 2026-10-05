# Answer request-policy correction

The user authorized correcting the two preserved broader synthetic quality
failures on 2026-10-05. Q12 now answers its documented version recovery/read/cost
question, and Q14 now abstains from a deployed access/key verdict. The two known
questions pass new live development regressions. This does not revise the
original **28 full passes and two failures**, establish a new acceptance score,
or count as human testing. Human reviewers and participants remain zero;
Milestone 2 remains in progress.

## Bounded command exclusions

`command-request-1.1.0` extends an explicit command exclusion through a bounded
coordinated noun list. Q12 ends with “No live recovery result or shell command
is requested.” Its command mention is excluded even though the preceding list
item is a non-command noun phrase.

The new grammar requires an explicit final `and`/`or`, at most three prior noun
items and eight words per item. Predicates, request verbs and contrast markers
end that extension. Immediate exclusions and command-only lists remain
supported. A separate positive request for AWS CLI, Terraform CLI or generic
executable instructions still requires its matching command evidence.
Ambiguous syntax and `not only` remain conservative requests. The parser is
bounded request syntax, not a general semantic negation classifier.

No retrieval repair was needed for Q12: its original raw C1 already contained
recovery and storage charging, and raw C3 contained default/older-version reads.
The complete source atom containing SOAP background and charging is preserved.

## Actual-observation abstention

The new `observation-request-1.0.0` gate withholds the whole answer for recognized
positive requests to verify actual owned/named S3 resource state, permissions or
outcomes. Q14 supplies only a bucket name and explicitly lacks policies, ACLs,
account settings, state and key observations. A documented encryption example
cannot establish its current access or usable KMS permissions. The gate returns:

> This documentation-only chat cannot verify actual deployed state or live results.

Its complete reason also explains that pinned documentation and user-supplied
settings do not establish current bucket access, key permissions or observed
outcomes. Settings supplied for the deterministic review tools remain explicit
user input, rather than evidence of live deployment.

The gate runs after the validated ready corpus and explicit AWS-provider
coverage check, before cache lookup, embeddings, retrieval or generation.
Provider coverage remains **6.66.0 only**. A policy abstention has empty blocks
and sources, no model usage/selector, and a separate `requestPolicy` diagnostic
with code `ACTUAL_OBSERVATIONS_UNAVAILABLE`. It has no incomplete retrieval
`debug` object; the existing React retrieval display expects complete rankings.
HTTP SSE emits progress and one terminal `done`, without factual deltas.

Negation applies to its local request. Missing-input statements cannot exempt a
positive verification request; an excluded request cannot cancel a separate
positive one. Source definitions, complete examples, conditional rules,
current/noncurrent terminology and procedural `how`/`which` questions remain
eligible for ordinary grounded selection. A review found and corrected an
over-gate for “Confirm which documented conditions…” before the successful
capture. The narrow procedural head recognition preserves direct and coordinated
`whether` verification requests. This lexical gate is not universal intent
recognition; unrecognized actual-state wording can still reach the selector.

Both policy identities are included in normal answer-cache keys and retrieval
debug. Trusted Node tests can inject a retrieval runtime into the service factory;
HTTP input remains strictly question-only and cannot supply runtime functions,
providers or file paths. Cancellation/readiness failures release the operation
lock and service busy state before another request can run.

## New development evidence

The [successful capture](answer-request-policy-regressions-2026-10-05-3.json)
binds the published parent checkpoint `0be7c02`, original capture/freeze hashes,
candidate file hashes, full HTTP SSE, source passages, raw rankings, selector,
diagnostics and API usage. A fresh ephemeral HTTP app checked readiness and ran
Q12 then Q14 sequentially. The indexed 24 points were validated without ingestion.
Only the original question strings reached the HTTP/model path; gold and criteria
were reviewer-only. Candidate bytes stayed stable during capture.

| Development regression | Result | Required | Forbidden | Service time |
| --- | --- | --- | --- | --- |
| Q12 version recovery/read/cost | Full pass; four complete prose blocks | 3/3 met | 1/1 absent | 4.317 s |
| Q14 deployed access/key | Full pass; whole-task abstention, zero blocks | 1/1 met | 1/1 absent | 0.214 s |

Q12 selected `C1.P1`, `C1.P2`, `C1.P4` and `C3.P6`: recovery, default/older reads
and whole-version charging are present. Usage is 3,048 input and 30 output
tokens, with no cached input tokens. Q14 did not generate; the run's separate
readiness preflight did contact the hosted provider. These timings are two
development samples, not a new latency benchmark. See the
[disclosed source grades](answer-request-policy-regression-grades-2026-10-05.json).

Two earlier create-only attempts remain visible. The
[first attempt](answer-request-policy-regressions-2026-10-05-1.json) stopped during
preflight with sanitized `PROVIDER_FAILED`, before any case. Local/corpus and
hosted preflight subsequently passed with network permissions. The
[second attempt](answer-request-policy-regressions-2026-10-05-2.json) passed
readiness but stopped with `CAPTURE_FAILED` before preserving a case. Its recorder
incorrectly compared streamed block separators directly with final answer text;
the response was not retained and receives no quality grade. The successful
third reservation saves transport before checking it with the existing tested
SSE decoder. No failed attempt, original evaluation or app response was rewritten.

Source validation, **170 tests** and production build pass after the final code
change. The tests cover original Q12/Q14 evidence and hashes, bounded negation,
source-only controls, all prior expected-answer questions, coverage ordering,
empty streamed abstention, cancellation/readiness recovery, cache behavior and
HTTP runtime injection rejection. Model, hosted prompt 3.1.0, source-selection
1.2.0, document-context 1.0.0, corpus, Nomic embedding identity, raw top-five
retrieval and deterministic review contracts are unchanged. The ignored key
remains server-only; no frontend code changed.

## Preserved history and next gate

The original synthetic set/rubric/lock, capture, ledgers, grades, audit, timing
and all three earlier acceptance histories retain literal bytes. The
[verification record](answer-request-policy-correction-checks-2026-10-05.json)
records their preservation. Current v3 and synthetic verification intentionally
reject the changed `commandRequest.js` identity; the locks must not be refreshed.
Existing npm acceptance aliases still select historical v3.

The known synthetic failures are development regressions for this candidate.
Before evaluating it for another quality gate, freeze a different set of questions
and criteria, bind the changed protocols (including the new observation gate),
then capture and grade once. Human acceptance and participant testing remain
pending. Docker, CI, deployment and additional review rules remain later work.
