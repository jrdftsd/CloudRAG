# Hosted source selection

Authorized follow-up on 2026-10-02 (Day 3), within Milestone 2. The hosted adapter
is implemented and passes offline checks. A replacement key and hosted prompt
3.1.0 pass live development checks on 2026-10-03. The subsequent user-authorized
activation makes this the app's default answer profile; retrieval remains local.

## Access and preserved preflights

The CloudRAG key was created through encrypted credential setup and saved to
ignored `.env.local`. It is not printed, checked into Git, embedded in client
code, or copied into reports. Temporary encryption private-key material was
removed after the write. Node loads the key only for explicitly invoked CLI
commands and the backend app using `--env-file=.env.local`.

The [initial preflight](openai-access-verification.json) records a successful
model lookup (HTTP 200), followed by a single failed structured generation
(HTTP 429, `credit_balance_exhausted`). OpenAI documents this as depleted prepaid
credits; [billing settings](https://platform.openai.com/settings/organization/billing)
is the next account action. Repeated requests do not resolve this condition.
No credits were purchased or billing settings changed. See the official
[error guide](https://developers.openai.com/api/docs/guides/error-codes).

The user replaced the local key on 2026-10-03. The separate
[replacement preflight](openai-access-verification-replacement-2026-10-03-1.json)
returns HTTP 200 for both model lookup and structured generation. No key appears
in reports, and the historical billing failure remains unchanged. The first
evaluation launcher found Qdrant stopped before capturing questions; restarting
the existing verified database restored readiness without re-ingestion.

## Profile and contracts

`config/generation.openai.json` pins `gpt-4.1-mini-2025-04-14`. GPT-4.1 mini
supports structured outputs and low-latency instruction following without a
reasoning stage. This makes it a candidate for the bounded selection task;
it does not establish CloudRAG latency or completeness. Standard listed prices
on 2026-10-02 are $0.40 per million input tokens and $1.60 per million output
tokens ($0.10 for cached input). See the official
[model page](https://developers.openai.com/api/docs/models/gpt-4.1-mini).

Before adding credits, `model: "gpt-6-luna"` is another starter option for simple
experiments. Its listed standard token prices are $0.10 input/$0.50 output per
million. It would need a separate verified profile, request configuration and
regression run; it is not selected by this adapter. Model access and quality
have not been tested. See [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna).

The provider sends only the current question and selected public documentation
passages, with instructions separated from serialized source data. It uses the
Responses API, strict JSON selection output, `store:false`, no tools/history,
an 800-token output cap and disabled truncation. `store:false` does not establish
zero retention; see [API data controls](https://developers.openai.com/api/docs/guides/your-data).

The API schema removes unsupported conditional/uniqueness keywords. The stricter
server schema still checks status, allowed passage IDs and duplicates before
expanding selections into complete source passages/code and validating citations.
See [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).
Provider errors are sanitized; billing failures have a distinct code and are
not retried. Identity is checked against the snapshot ID, not a weight digest.
Refusals abstain; incomplete or malformed responses fail visibly.

Hosted input uses `2 * UTF8Bytes(serializedPrompt) + 1024` as a conservative
bound, reserving output space within a 32,768-token policy budget. API-reported
usage is authoritative and must fit the bound. This is not Qwen tokenizer parity.
The policy may include more complete chunks than the local 4,096-token window;
record included/excluded IDs when comparing providers. Raw retrieval remains K=5.
Embedding identity, collection, corpus bytes and frozen case sets are unchanged.

Hosted prompt `3.1.0` retains the selection protocol and adds a general instruction:
for block-containment/nesting questions, select the complete available code showing
outer structure as well as requested field definitions. The first hosted run's
omission is preserved; the local Qwen system prompt is unchanged. Prompt version
is part of the profile/cache identity.

## Observed development results — 2026-10-03

Both runs use all 24 existing cases; expected answer/abstention status matches
24/24 in each. [Manual source grades](hosted-inference-grades-2026-10-03.json)
are separate from that status check:

| Hosted prompt | Source review | Model-backed full-answer latency |
| --- | --- | --- |
| 3.0.0, [initial run](hosted-answer-results-replacement-2026-10-03-1.json) | 22 full passes, 2 partial | 1.93–5.51s; median 2.43s |
| 3.1.0, [corrected run](hosted-answer-results-nesting-fix-2026-10-03-1.json) | 23 full passes, 1 partial | 2.12–2.78s; median 2.34s |

Each timing range covers 20 requests that invoke the hosted selector, including
two correct model abstentions. Four other requests use policy/command-evidence
gates. Every application-cache lookup misses; API-reported cached input totals
zero. The 28 final citation quotes match the saved source content exactly.
All seven existing critical regressions pass, including KMS outer nesting, ACL
negation, missing live state, retention ages and public-policy restrictions.

T02 still gives correct optionality and MFA-delete values but omits the frozen
extra action-scope criterion. That criterion extends beyond the explicit question
and is retained unchanged. Whole source atoms can include unrelated background.
These are implementing-agent grades of development questions; the nesting case
was used for prompt correction. Independent acceptance and real participants
remain pending. The runs do not establish p95 or arbitrary-topic quality/speed.

The [live HTTP/SSE check](hosted-chat-transport-2026-10-03.json) records a 2.56s
first KMS answer, an identical 0.68s process-cache repeat, validated answer events,
and readiness/lock recovery after client cancellation. The cancellation occurred
at the generating stage and may interrupt model verification before the Responses
POST; it does not prove revocation of already completed API work or charges.

The credential-verification task restored Qwen 7B. The subsequent activation
task now uses OpenAI in the app. Browser checks show 3.3s for an ACL answer,
0.8s for its identical process-cache repeat, and 2.7s for the complete KMS
definitions/nesting answer. These individual observations do not establish p95.
The final restart/Stop regression check returns another fresh ACL answer in
4.4s; the sidebar recovers correctly. Browser fresh samples span 2.7–4.4s.
The final identical cached repeat takes 1.2s; cache samples span 0.8–1.2s.

## Active app and explicit local alternative

```powershell
# Server-only key in ignored .env.local; Ollama embeddings and Qdrant ready.
npm run build
npm start
# Alternative: stop the server, then run pinned Qwen 7B without an API key.
npm run start:local
```

Startup chooses one of two checked-in profiles. HTTP input accepts only a
question; it cannot choose providers, endpoints, credentials or file paths.
The questions view shows OpenAI and warns that questions/selected sources are
sent to OpenAI and usage is billed. Billing, authentication and rate-limit
failures use distinct sanitized messages. No provider fallback or retry is added.
Deterministic review tools still use verified local evidence without generation.

[Activation checks](hosted-app-activation-2026-10-03.md) verify cited passages,
revision/link inspection, retrieval diagnostics, cache display, Stop and recovery.
The key is absent from built frontend assets. Browser Stop aborts the request;
it does not establish reversal of already completed API work or charges.

## Repeat development evaluation

Run from the repository with the existing Ollama embeddings and Qdrant ready:

```powershell
# Each label must be new; reports cannot overwrite earlier observations.
node --env-file=.env.local backend/scripts/verifyOpenAiAccess.js funded-preflight-1
node --env-file=.env.local backend/scripts/evaluateHostedAnswers.js funded-regression-1
```

The first command makes one small structured generation. Run the second only
after that succeeds. It captures the frozen 12+8+4 development cases, preserves
source mappings, API usage and elapsed times, and stops at the first provider
error. Public reports go under `docs/`; raw captures are Git-ignored under
`evaluation/results/`. These cases have already informed development; expected
status agreement is not semantic acceptance. Grade relevance, completeness,
code structure, warnings, false abstention and citations against the saved
criteria. Participants remain zero; independent acceptance is pending.

Measure fresh requests and process-cache repeats separately. Report full validated
answer latency; buffered output is unchanged. A hosted candidate must pass the
critical source/completeness cases and demonstrate the ten-second target before
promotion. The observed hosted run meets that timing target in this development
set; the rejected preflight timing is never counted as an answer.

Activation verification: pinned-corpus validation, 99 tests and React build pass.
The original 97-test adapter checks remain historical. Docker, CI and deployment
remain separate follow-ups. Independent acceptance and real-user testing remain pending.
