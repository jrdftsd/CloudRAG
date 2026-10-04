# Local React application

From the repository root run `npm run build`, then `npm start`, and open
http://127.0.0.1:3001. For development use `npm run dev:frontend` alongside
the backend. See [local app documentation](../docs/local-rag.md).

`npm start` loads the server-only key from ignored `.env.local` and selects
pinned OpenAI answers. Questions and selected public passages go to OpenAI;
usage is billed. `npm run start:local` selects pinned local Qwen 7B explicitly.
Ollama embeddings and Qdrant remain local. Never put secrets in frontend variables.

The interface keeps history in memory for display only, consumes POST SSE,
supports cancellation, maps citation buttons to inspected sources, and exposes
retrieval diagnostics. The questions view displays the active provider, a hosted
data/cost notice, elapsed answer time and cache hits. Backend services must be
running for real answers. Provider errors are shown without silent fallback.
