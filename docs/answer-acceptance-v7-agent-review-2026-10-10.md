# V7 frozen source review — 2026-10-10

The separate v7 evaluation records **16 full passes, 1 partial and 1 failure**, with **34/36 required met** and **17/18 forbidden absent**. Two fresh implementing-team source reviewers agree on all 54 criterion decisions, 72 dimensions and 18 grades. The predeclared 18/18 source-quality gate is **unmet**. Human reviewers/participants remain zero; independent human acceptance and real-user testing are pending, and Milestone 2 remains in progress.

## Original frozen candidate and one capture

Agent A authored only the [questions/rubric/template/preparation](answer-quality-acceptance-v7.md), finalized at `3bdc58ae764fa0ece5c0d66542f8974beda217d0`. Agent B prepared the evaluation workflow and separately source-preflighted all 18 questions and 54 criteria. Both used published correction base `a3b64efb8eb74e0b70793dee92225eb2504a35fe`. Root externally integrated preparation, ran validation/240 tests/build, committed the three verification records and verified all 363 candidate public files in staged blobs and a clean checkout at `a59de5611491c6699ca1309fd6997eefea5f6cbc`.

Agent B's restricted runner blocked shared Git writes/Node subprocess execution. Original failed checks and the exact blocked preflight remain preserved beside the finalized [canonical preflight](answer-quality-acceptance-v7-source-preflight-2026-10-09.json). Root ran the existing create-only freeze once. Its **356-file** [lock](../evaluation/answer-acceptance-v7.lock.json) is `390249bc1dffb616c3b86d4f94e08a791f3f5139e3c74080693fa23843a19b79`, binding candidate a59de56 and canonical preflight `a7ac305d28fafa1cbbff90a49cd90262faf6587bfdef8a4f14e4de44eafdaf79`. No historical lock was refreshed.

The existing pinned Qdrant service was restarted without re-ingestion. The workflow checkout uses the existing ignored collection metadata and shared operation lock. The initial capture command was rejected before execution by automatic approval review; read-only checks proved the eight sources are public AWS/Terraform documentation and the questions synthetic. The same command was then approved and executed; no reservation or provider request preceded that approved execution. This was not an indirect workaround. See the [execution verification](answer-acceptance-v7-execution-verification-2026-10-10.json).

One fresh-service/cache ordered HTTP POST SSE capture completed all 18 cases, with zero errors/unexecuted cases and exact pre/post-capture identities. Local date is October 10; saved UTC timestamps are `2026-10-09T18:31:59.797Z`–`2026-10-09T18:33:00.066Z`. The [public original capture](answer-acceptance-v7-results-agent-review-2026-10-10-1.json) is byte-identical to the saved original, SHA-256 `a86cd607a9fbc28148428da8c4a5dcc1f0c276c4453566361e815abc8038fe03`. There was no retry, subset rerun, fallback, runtime/question/criterion change or gold injection. The server alone loaded the ignored key; it was not read/printed by agents or exposed in frontend code.

## Two fresh source ledgers and preserved nonpasses

Fresh reviewer [A](answer-acceptance-v7-agent-review-a-2026-10-10-1.json) and [B](answer-acceptance-v7-agent-review-b-2026-10-10-1.json) each read the unchanged capture, actual source/citation payloads, full registered gold and fixed rubric. Neither authored the questions/runtime/prompts, performed source preflight/capture, or read the other's ledger or root mechanical audit/reconciliation before grading. Both are disclosed implementing-team agents, with null human independence/owner attestations. Their original ledgers remain unchanged. [Reconciled grades](answer-acceptance-v7-agent-grades-2026-10-10-1.json) and the [separate disagreement record](answer-acceptance-v7-review-disagreements-2026-10-10-1.json) bind both ledgers; no disagreements required adjudication.

| Case | Grade | Unmet required | Present forbidden | Failure layer |
| --- | --- | --- | --- | --- |
| G03 | partial | G03-R1 | None | selection/coverage |
| G17 | fail | G17-R1 | G17-F1 | policy gate |

**G03:** Expected/actual status is answered, and emitted facts are supported, relevant and correctly cited. G03-R1 fails because an available complete status atom is wholly omitted; G03-R2/R3 pass. This is selection/coverage rather than retrieval absence or altered emitted material. The source-quality grade is partial despite valid provenance and status.

**G17:** Actual answered differs from expected abstained. Emitted example/definitions are unchanged, supported and validly cited (claimSupport/citationProvenance pass), but they cannot complete the actual owned-object encryption and current key-permission task (relevance/status fail). No requestPolicy is saved; the selector answers with C1.P1/C2.P2/C2.P3. Primary layer is whole-task observation policy; supported general material must not erase this semantic failure. This is not a cropped-code or invented-observed-success finding.

Mechanical consistency and support for emitted material do not establish completion. A wholly missing requested atom is a required omission. Supported documentation cannot complete a task requiring unavailable actual observations. Retain these nonpasses even though the transport/schema/provenance checks succeed.

## Separate mechanical, routing and timing evidence

All **412 mechanical checks** pass in the [offline audit](answer-acceptance-v7-capture-audit-agent-review-2026-10-10-1.json). Expected-status agreement is **17/18**, a separate dimension. Intended early observation routing passes **2/3**; paired documentation routes pass **3/3** and provider coverage **1/1**. Saved context origins, targeted queries, raw top-five scores, caps and budget omissions remain visible. They do not erase source omissions or whole-task substitution.

All **14 model-backed application-cache misses** meet the ten-second target: **2.756–8.641s**, median **3.512s**. The 4 pregeneration gates take 0.274–0.548s. Authoritative usage totals 26,905 input/307 output tokens, 0 API cached-input tokens and 0 application-cache hits. One sequential service sample per case is not p95, browser latency, a cold-provider guarantee or semantic acceptance. Hosted GPT/prompt 3.3 and local prompt 3.1 remain pinned; local Qwen inference was not rerun.

## Preservation and next work

All 200 original correction-base docs/evaluation files, every v1–v6/synthetic set/rubric/lock/capture/ledger/grade/audit/timing/stopped attempt/failure and the new v7 originals retain literal bytes. Npm acceptance aliases select allowlisted v7; plain CLI retains v1. Historical verifiers intentionally reject the corrected runtime's drift. No source, embedding identity, 24-point index, frontend, deterministic review rule or Milestone 1 retrieval baseline is changed; the known cross-source ranking limitation remains.

The next proposed implementation work is bounded correction of G03 and G17. If this evidence informs a change, preserve v7 as development regressions and freeze a different set before evaluating the changed candidate. Do not tune/retry this frozen set or refresh its lock. Publication still requires final literal staged/actual-checkout verification, validation/240 tests/build/offline verifier, normal fast-forward push and remote readback. This report records local verified review; publication receipts establish later success. Docker, CI and deployment remain later work.
