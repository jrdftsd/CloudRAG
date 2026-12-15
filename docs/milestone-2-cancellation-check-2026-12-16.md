# Milestone 2 cancellation check — 2026-12-16

**FV3 (Stop and recovery) is now met within this single-request check.** Stop was clicked while a real OpenAI Responses request was in flight. The request was aborted, no answer text was released, and the app accepted new requests afterwards. **Milestone 2 remains in progress pending the owner's decision.**

This closes the one item left unverified by the [October 22 final verification](milestone-2-final-verification-2026-10-22.md), whose report is unchanged. The owner authorized this check with a limit of one billed request. It is a developer check of the mechanism, not a quality evaluation, human testing or independent acceptance.

## Result

The app ran from commit `d24cf1f8e5468cb3c168e30ab6735b11c3d7687a` with the default hosted profile, `gpt-4.1-mini-2025-04-14`. The real UI and its Stop button were used. In October the Stop command arrived after the answer had finished. This time the page waited on a local signal that fired when the provider request body was sent, then clicked the button itself.

| Event | UTC, 2026-12-15 |
| --- | --- |
| Question submitted | 17:58:36.756 |
| Responses POST body sent | 17:58:39.773 |
| Stop clicked; browser request aborted | 17:58:39.776 |
| Server's provider signal aborted | 17:58:39.779 |
| UI shows Stopped, with no answer text | 17:58:39.778 |
| Provider request rejected with `AbortError` | 17:58:39.782 |
| UI shows Answer services ready | 17:58:41.138 |

- The stream contained progress and source events only: no `delta`, no `done`. No provider response headers or body were received.
- Afterwards `/api/ready` returned HTTP 200 with `ready:true`, and no collection lock remained.
- A follow-up question about AWS provider 5.86.0 completed in 184 ms with the expected out-of-coverage abstention. This confirms the service and collection lock were usable again without a second generation.
- Exactly one Responses POST was sent. Token usage is unknown because no response was received. Cancelling does not prove that OpenAI stopped work or waived charges.
- A completed generation after a cancellation was not exercised. The October check covers normal completion separately.

Browser and server times come from the same computer; differences of a few milliseconds do not establish ordering between them.

## Environment differences

- Windows Smart App Control blocked the pinned, unsigned `qdrant.exe` (Code Integrity events 3033 and 3077). It was left on. With the owner's approval, the same Qdrant version, 1.19.1, ran from the official Docker image on a copy of the data, bound to `127.0.0.1`: 24 points, status green. Image digest: `sha256:12364fe851b9f17356fc88189fc06d1b521262e04659ec7345975b00c9246a10`.
- This was a temporary container for the check. No Docker packaging was added to the repository. The native `npm run qdrant:start` path remains blocked on this computer.
- The first attempt stopped at readiness because the OpenAI key had expired. No Responses request was sent. The owner replaced the key.

## Observation: partial provider versions are not recognized

The first follow-up asked about "Terraform AWS provider version 5.0". The coverage check in `backend/src/generation/grounding.js` recognizes only three-part versions such as `5.86.0`, so the request continued to generation, where this check's one-request limit blocked it and the UI showed a failure. That failure came from the harness.

The gap itself is in the app: without the limit, the question would have reached the model with only 6.66.0 sources. What it would have answered was not tested. The recognition is documented as bounded to explicit numeric versions. No runtime change is made here.

## Evidence and preservation

Sanitized provider events, browser summary, readiness records, harness and a screenshot of the stopped state are local-only and ignored by Git, under `evaluation/results/m2-cancellation-check-2026-12-16-1/`. `npm run build` passed. Full tests were not rerun because no app code changed. All 464 tracked files matched their committed bytes before and after. No lock, capture, historical report or runtime file changed.

## Remaining decision

FV1 to FV4 are now met within their stated limits. The owner still needs to accept or decline the prototype boundary and deferrals proposed in the [exit review](milestone-2-exit-review-2026-10-22.md). The original v9 result stays 11 full passes, one partial and six failures; broad answer quality remains unmet. Human reviewers and participants remain zero.
