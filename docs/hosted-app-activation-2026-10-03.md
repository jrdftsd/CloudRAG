# Hosted answers activated in the local app

2026-10-03, Day 4, Milestone 2. The user authorized activation after the
[hosted development evaluation](hosted-inference.md). The app now uses pinned
`gpt-4.1-mini-2025-04-14`, hosted prompt 3.1.0, for source selection. It copies
validated source passages before releasing answer text. Embeddings and Qdrant
remain on this computer; the eight sources, fifteen labels/questions and raw
top-five ranking are preserved.

## Startup and visible behavior

- `npm start` loads the Git-ignored server `.env.local` and selects the fixed
  OpenAI profile. `npm run start:local` explicitly selects the unchanged Qwen
  7B profile without loading that env file. Stop the current server first.
- HTTP input remains question-only. It cannot select a provider, credential,
  endpoint or profile path. No silent fallback or paid retry is added.
- Readiness exposes only safe provider/model metadata. The questions view shows
  OpenAI, the pinned model, local retrieval and the hosted data/cost notice.
  Ask waits for provider identification so that disclosure is visible first.
- Authentication, missing-key, billing, model-access, rate-limit and timeout
  failures have distinct sanitized messages; raw provider errors are withheld.
- The sidebar refreshes readiness after answers and Stop. A busy-only status
  check repeats while server cancellation cleanup finishes; generation is never
  automatically retried. A browser-discovered stale unavailable label is fixed.
- Sources, retrieval diagnostics, exact-answer cache and buffered SSE behavior
  remain available. The deterministic review tools still use local evidence.

## Verification

Pinned-corpus validation passes; all 99 tests pass and the production build
succeeds. The two added test cases cover fixed startup profiles and sanitized
billing/readiness failures. Existing HTTP tests also reject provider/path input.
The actual server key is absent from the final frontend build; its env file is
ignored and untracked. No credential is copied into this record.

Browser checks use public synthetic questions:

| Check | Observed result |
| --- | --- |
| ACL behavior | Full warning: ignoring does not prevent new public ACLs or remove existing ACLs; first answer 3.3s |
| Exact ACL repeat | Same validated passage, `Cached` badge, 0.8s |
| Citation inspection | Exact quote, S3_PUBLIC_ACCESS_CONFIG, immutable revision and versioned official URL |
| KMS definitions/nesting | Both fields plus complete outer `rule` / inner `apply_server_side_encryption_by_default` example; 2.7s |
| Ranked retrieval | Five rows and evidence labels; similarity is explicitly not confidence |
| Stop and recovery | Stopped row, editable input, refreshed readiness and successful subsequent question |
| Unsupported RDS | Insufficient-evidence abstention without invented answer |
| Versioning review | Local restriction still works; Enabled → Disabled, 10ms observed |
| Layout | Provider/cost display and answer controls checked at normal narrow and desktop widths |
| Browser console | No error entries during verification |

A rebuild regression check repeats the ACL answer in 3.1s and confirms that the
sidebar recovers to `Answer services ready`. These are individual full-answer
observations. After the final server restart, another fresh ACL request takes
4.4s and readiness recovers after Stop and after the answer. The measured browser
fresh-answer samples therefore span 2.7–4.4s. Its final cached repeat takes 1.2s,
so browser cache samples span 0.8–1.2s. These observations do not guarantee a
response time or establish a percentile. The earlier
24-case evaluation and original billing/nesting failures remain preserved in
their separately labeled reports.

The browser Stop checks may abort before the paid generation starts. They verify
client/server recovery, not reversal of completed provider work or charges.
Only questions and selected source passages go to OpenAI; browser history is
display-only. API usage is billed. No deployment, commit or push was performed.

## Remaining acceptance

The hosted development source grades remain 23 full passes and one MFA-detail
partial. Independent completeness/relevance acceptance and real-user testing
remain pending; participant count is zero. Milestone 2 is still in progress.
Next work should freeze separate acceptance questions and criteria, preserve
failures, and avoid tuning against that same set while grading it.
