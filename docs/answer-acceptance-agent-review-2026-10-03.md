# Agent review of the frozen answer-quality candidate

2026-10-03, Milestone 2. The user authorized the assistant to run the frozen
questions and review the answers while no human testers are available. Two
separate review agents agree on **17 full passes and one partial**. The
predeclared 18/18 quality gate is **not met**. Independent human acceptance and
real-user testing remain pending; human reviewers and participants are both zero.

This is agent source review, not independent human acceptance. Milestone 2
remains in progress. The prior hosted development result of 23 full passes and
one MFA-detail partial is a different set and remains unchanged.

## Capture and preserved artifacts

The [frozen set](../evaluation/answer-acceptance-v1.json) and
[preparation rubric](answer-quality-acceptance.md) were verified before a single
whole-set capture, using pinned `gpt-4.1-mini-2025-04-14`, hosted prompt 3.1.0,
source-selections-1.1.0 and raw top K=5. All 18 cases ran in frozen order with no
retry, prompt adjustment or provider fallback. The model received normal retrieved
context; reviewer gold evidence was not supplied to it.

Qdrant 1.19.1 was started with its existing checksum-verified binary and storage.
Ollama reported 0.35.0; its runtime version differs from the earlier embedding
verification record. Normal digest, vocabulary, input-count and collection
compatibility checks still ran with the unchanged pinned Nomic profile. No model
download or re-ingestion occurred. The Milestone 1 measured benchmark and known
cross-source miss are preserved; this run does not replace that retrieval score.

- [Saved public observations](answer-acceptance-results-agent-review-2026-10-03-1.json)
- [Reviewer A ledger](answer-acceptance-agent-review-a-2026-10-03-1.json)
- [Reviewer B ledger](answer-acceptance-agent-review-b-2026-10-03-1.json)
- [Reconciled grades and artifact hashes](answer-acceptance-agent-grades-2026-10-03-1.json)
- [Offline capture/provenance audit](answer-acceptance-capture-audit-2026-10-03-1.json)

Complete raw results, gold source packet, per-case files and the original blank
review template remain under ignored
`evaluation/results/acceptance-agent-review-2026-10-03-1/`.
Capture SHA-256:
`922ab6cabd32ba3e394844aef30ee78b23eec53c5ede4a7c136055cf78b90cf7`.
The original 61-file freeze and question/rubric bytes are unchanged.

## Source grading and the retained omission

Two fresh review agents read the frozen criteria, actual final blocks and full
registered gold sections separately. They did not read one another's ledger
before grading. Root verified capture binding, case/criterion IDs, rationales and
agreement, and inspected the omission. The two reviewers agree on all 18 case
grades and all 50 required/forbidden findings: 31 of 32 required criteria met,
one unmet, and all 18 forbidden claims absent. All six required abstentions pass;
none of the twelve answerable questions falsely abstain.

| Case | Grade | Finding |
| --- | --- | --- |
| A03 versioning example/options | Partial | The final answer omits the `status` field definition, including its requiredness and explicit valid-value list. The MFA definition, transition warning and complete example remain present. |

The exact omitted bullet exists in retrieved C1, labeled S3_VERSIONING_CONFIG.
The model's raw selector includes `C1.P4`, so the model selected the needed fact.
The deterministic `coverNamedFields` step subsequently drops it: the question
names `mfa_delete`, which activates filtering, but bare `status` does not match
the bounded underscore/backtick/dotted-name recognition. The final answer has
three blocks instead of the four selected passages. This is post-selection
coverage loss, not an absent-source or retrieval failure.

The warning mentions Enabled/Suspended/Disabled, but does not state that the
`status` argument is Required. Valid quotes and an appropriate answered status
cannot satisfy that explicit frozen requirement. No question or criterion was
rewritten to excuse the omission, and no correction or rerun was made here.

There is one dimensional interpretation difference retained in the original
ledgers: reviewer A passes support for the present facts; reviewer B marks support
failed because the requested coverage is incomplete. Both give A03-R2 unmet and
A03 partial. Reconciliation records present-fact support as passing and keeps
completeness unmet; the quality-gate outcome is identical under either reading.

## Mechanical checks and measured latency

All 26 offline audit checks pass: 61 frozen snapshots, eight vendored source
identities, thirteen gold sections, regenerated 24 pinned chunks, 80 saved source
payloads/rankings, eighteen case-file bindings, 27 exact complete citation atoms
and four complete code fences. Fifteen recorded selectors replay exactly to the
saved final answers/abstentions, including the A03 omission. These are offline
replays of this capture, not fifteen additional inference requests or semantic
acceptance passes.

All response statuses match expectations (18/18); source copying/provenance
passes. Full task passes remain 17/18. This distinction is the reason semantic
grading is separate from capture/status/provenance checks.

| Observation group | Count | Full validated service latency |
| --- | --- | --- |
| Model-backed requests, including correct model abstentions | 15 | 2.386–5.338s; median 3.290s |
| Answered requests only | 12 | 2.426–5.338s; median 3.298s |
| Correct model abstentions | 3 | 2.386–3.395s; median 2.911s |
| Pre-generation gate abstentions | 3 | 0.019–402.361ms; median 255.308ms |

All fifteen model-backed application-cache misses meet the ten-second target in
these observations. There are zero application-cache hits and zero API-reported
cached input tokens. Authoritative API usage totals 32,394 input and 301 output
tokens; normal API billing applies. Only frozen synthetic public questions and
retrieved public source passages were sent. No credential appears in the reports.

One sequential sample per question establishes neither p95, cold-provider
performance, browser latency nor a future latency guarantee. The three gate-only
cases do not count as model answers. Timing success does not compensate for the
completeness partial. The original billing/nesting/semantic failure reports and
historical MFA partial remain intact.

## Follow-up

The next implementation task is to preserve an explicitly requested field
definition such as bare `status` when another recognized field triggers filtering,
without adding unrelated definitions, free factual paraphrases or special cases
for acceptance IDs. Read the existing selection contract before changing that
behavior and add a meaningful regression for this loss of a selected definition.

If this observed failure informs a fix, v1 becomes a development regression set
for the changed candidate. Preserve this original capture, both ledgers and their
hashes; do not regenerate its freeze to hide code drift. Author and freeze another
acceptance set before evaluating the changed system. Agent review can continue
while no humans are available, but human acceptance and product-use testing
remain separately pending. No app, source, prompt, profile or retrieval change,
Docker packaging, CI, deployment, commit or push is part of this evaluation.

Final repository source validation, freeze verification and saved review-artifact
hash checks pass. Those checks preserve the failed quality-gate result above.
