# Milestone 2: local grounded answer application

Started on 2026-10-01, Day 2. This adds an Express API, local Qwen generation,
traceable citations, conservative abstention, POST SSE, and a React interface.
The Milestone 1 sources, evidence labels, embeddings, collection, and retrieval
benchmark remain unchanged. The application uses the first five raw results.
On 2026-10-03 the user authorized OpenAI answer activation. The app runs locally;
generation uses the pinned hosted profile, with an explicit local Qwen alternative.

## Run locally

Requires Node.js 22.12+ (Node 24 recommended), Windows PowerShell, Ollama, and
the Milestone 1 ingestion profile/data. Default answers require `OPENAI_API_KEY`
in the ignored server-side `.env.local`; API usage is billed. Local Qwen answers
are available with `npm run start:local` and require no API key.

```powershell
npm ci
ollama pull nomic-embed-text:v1.5
npm run qdrant:install
npm run qdrant:start
npm run ingest
npm run build
npm start
```

Open http://127.0.0.1:3001. For local generation install `qwen2.5-coder:7b`, then
stop the server and run `npm run start:local`. If a mutable model tag resolves to a different digest,
the application rejects it; deliberately verify and update the profile rather
than bypassing that check. Existing installations need only Qdrant, Ollama,
`npm run build`, and `npm start`.

For development run `npm start` and `npm run dev:frontend` in separate terminals;
Vite runs on 127.0.0.1:5173 and proxies /api to the backend. Both listeners are
local. `npm start` explicitly loads `.env.local` in the backend; other environment
files are not automatically loaded. `start:local` does not load the key file.
In a built installation the backend serves the compiled frontend itself.

```powershell
npm run answer -- "How do I enable S3 versioning in Terraform?"
npm run generation:verify
npm run evaluate:answers
# Requires npm start in another terminal:
npm run chat:verify
```

## Local generation identity and token budgets

`config/generation.local.json` pins qwen2.5-coder:7b by digest, independently of
the embedding profile. `config/tokenizer.generation.json` pins the official
Qwen tokenizer at revision c03e6d358207e414f1eca0bb1891e29f1db0e242 with file hashes.
Its Apache-2.0 license is vendored beside the assets.

The native vocabulary IDs and runtime prompt-token parity are verified in
`generation-verification.json`. The first probes used an 8192-token context;
the application uses 4096 tokens, reserving 800 output tokens plus 32 margin.
Every completed answer also checks exact runtime/local input-token parity.
The generation tokenizer differs from Nomic's embedding tokenizer.

The local Qwen profile builds a raw ChatML prompt and counts that exact prompt.
It excludes complete source chunks if the prompt would exceed the budget;
it never slices HCL to fit. Excluded IDs are visible in retrieval diagnostics.
Ollama receives explicit num_ctx, num_predict, temperature 0, and seed 42.
Incomplete/output-limited responses are errors and are never presented as answers.
The per-generation timeout is 180 seconds; a CPU-only 7B model can be slow.

The smaller source-selector candidates were retested under the extractive protocol
and rejected for missing structure/incorrect abstention. See
[selector-inference-decision.md](selector-inference-decision.md) for controlled
cold-model observations and the pending hardware/provider choice. Trusted CLI
experiments can pass `generationConfigPath` to the service factory; the HTTP
contract and local 7B profile remain unchanged.

The subsequent authorized [hosted selector experiment](hosted-inference.md)
adds an OpenAI profile. It keeps the same public grounding contract and
raw top-five retrieval, with a separate hosted input-budget policy. The initial
credit failure is preserved; the replacement credential and prompt 3.1.0 now
pass live development checks at 2.12–2.78 seconds. One MFA-detail partial and
independent acceptance remain pending. The subsequent activation task makes
`npm start` use that profile, with `.env.local` loaded through Node's `--env-file`
flag. The app shows the provider and hosted data/cost notice. Startup selects only
fixed checked-in profiles; HTTP input cannot select providers or file paths.
There is no silent fallback. Existing answer/evaluation CLI tools retain their
local default unless a trusted script explicitly selects a hosted profile.

## Answer and citation contract

`backend/schemas/GeneratedAnswer.schema.json` defines status, reason, and factual
blocks. Each answered block carries citations containing a source ID and a
verbatim source passage. The model now selects actual passage IDs and writes no
factual paraphrases. The server copies complete prose/list units or code fences,
preserving warnings and negations, and attaches the exact unit as its quote.
An answered response also includes retrieved definitions of explicitly named
Terraform fields through a bounded coverage check. The public contract and
source/code provenance are validated before [C1], [C2], etc. are rendered.
See [source-selection-answers.md](source-selection-answers.md) for protocol 1.1,
name-recognition limits, preserved failures and separately labeled replay/live checks.

Each source ID maps to point ID, evidence ID, document ID, heading, content hash,
source revision, source type, canonical URL, and exact retrieved content.
Generated links/inline citation markers are rejected. Generated fenced code must match cited source text or whole copied Terraform resource blocks. The latter comparison preserves every lexical token and quoted value while allowing formatting changes and omission of unrelated example resources. Heredocs require exact text comparison. Unclosed fences or invented examples fail closed.

**Citation validity establishes provenance, not complete relevance.** Whole
passages avoid free paraphrase contradictions, but the model can still choose
irrelevant passages or omit warnings. Inspect every requested part against the
passages; development checks are limited evidence, not a broad accuracy claim.
The exact quote restrictions
are enforced independently by backend validation.

## Abstention and completeness

No similarity threshold is called confidence. The local MVP applies a documented,
conservative scope policy: explicit requests involving RDS, EKS, Azure, EC2,
DynamoDB, CloudFront, Lambda, GCP, or Kubernetes abstain, including mixed S3
questions. Questions without S3/bucket/noncurrent/object-version context also
abstain rather than guessing a service. This policy intentionally limits recall;
it is not an open-domain classifier.

Explicit requests for AWS recommendations require an AWS source in the selected
context; Terraform requests require a Terraform source. These family checks are
necessary but do not prove topic relevance. The model must abstain if any requested
fact is absent; invalid/missing citations also become abstention. The known s3-12
gap therefore remains visible instead of being filled from model memory. Explicit CLI/command requests also require a command for the requested executable family in the selected content; a Terraform language fence does not count as command evidence.

The system prompt marks source text and questions as data, strips reserved chat
control tokens, and forbids following instructions embedded in documents. These
measures do not constitute an exhaustive prompt-injection defense.

General chat also checks recognized explicit numeric AWS-provider versions
against the validated manifest before cache lookup and generation. Unsupported
versions abstain without mismatched citations. This covers bounded phrases such
as `AWS provider 5.86.0`; it is not arbitrary dependency detection or version-range
parsing. See [answer-quality-review.md](answer-quality-review.md) for exact limits,
the preserved coverage failure and targeted correction. The subsequent source
selection correction is documented separately; independent acceptance remains pending.

## Streaming and cancellation

`POST /api/chat` accepts exactly `{ "question": "..." }`, maximum 2000 characters.
History is display-only and retained in browser memory; it is never sent to the
backend. Refreshing clears it. `GET /api/ready` validates the selected generation
identity and local embedding/collection readiness, and exposes safe provider/model
metadata. The server rejects other origins and limits JSON bodies. Provider and
billing failures use distinct sanitized messages without credentials/raw errors.

The SSE protocol is:

- `status`: retrieval or live generation progress.
- `sources`: selected chunks and retrieval diagnostics.
- `delta`: complete answer blocks released after validation.
- `done`: authoritative answer/abstention with sources, usage, and elapsed time.
- `error`: request failure; not an answer or an abstention.
- Comment heartbeats keep an otherwise quiet stream active.

**This is a buffered answer stream, not raw token-to-screen streaming.** Local Ollama
streams NDJSON to the backend; hosted selection uses a nonstreaming structured
response. Unvalidated draft text is withheld. The client
shows live progress while generation runs and receives validated blocks afterwards.
This is a deliberate first-version tradeoff for citation validation.

Stop aborts the fetch, the server aborts the selected provider request, and the request releases the
collection lock. One generation runs at a time. Aborting does not reverse completed
hosted API work or guarantee that usage is not billed. CLI ingestion/search and the app
share the collection lock, preventing corpus mutation during generation. A hard
process kill can leave a lock; follow the Qdrant recovery notes after verifying
the owning process has stopped. Provider failures, cancellation, and abstention
are distinct outcomes. The frontend SSE parser handles split/coalesced frames,
CRLF, UTF-8 splits, and heartbeats rather than assuming network chunks are events.

## UI and validation

The React interface exposes cited source passages, pinned revisions, supporting
quotes, official source links, and a ranked retrieval debug table. Model content
renders as text/code, not injected HTML. It supports small screens and keyboard
controls. No hosted app deployment, persistence of conversations, Docker packaging,
production authentication, quotas, or CI is added in this milestone.

Validation uses the original retrieval tests plus meaningful grounding, token
budget, provider failure, stream-fragmentation, request validation, and cancellation
tests. Real model smoke results are recorded separately in `answer-smoke-results.json`;
raw results are ignored under evaluation/results. Live HTTP/model cancellation
is recorded in `chat-transport-verification.json`. These are development checks,
not a held-out evaluation or calibrated abstention threshold.

Official implementation references: [Ollama generate](https://docs.ollama.com/api/generate),
[React createRoot](https://react.dev/reference/react-dom/client/createRoot), and
[Vite guide](https://vite.dev/guide/).

See milestone-2-checks.md for completed development checks and manual answer inspection.



See [answer performance and development review](answer-performance.md) for the five-minute cache, smaller-model trials, and measured latency limits.

The hosted app's subsequent selected-field expansion correction uses
`source-selections-1.2.0`; see
[its contract and offline regression](selected-field-coverage-correction-2026-10-03.md).
The model/profile, SSE, grounding and cancellation contracts remain unchanged.
V1 is historical development regression evidence after this correction; the
[v2 acceptance candidate](answer-quality-acceptance-v2.md) is separately frozen.

The subsequent 2026-10-04 correction preserves that selection protocol and adds
`document-scoped-context-1.0.0` and `command-request-1.0.0`. Read the
[answer-context contract](answer-context-correction-2026-10-04.md) before changing
answer retrieval, exclusions or diagnostics. Raw top-five rankings remain visible;
bounded named-document additions are separately labeled. V1/v2 failures are
retained as development evidence. The [v3 rubric](answer-quality-acceptance-v3.md)
governs the next frozen evaluation; human acceptance remains pending.
