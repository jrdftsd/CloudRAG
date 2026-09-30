# CloudRAG

An AWS and Terraform retrieval assistant under development. The current scope
is **Milestone 1: Retrieval Baseline**, with the local retrieval baseline implemented and reviewed.

## Current state

- Eight official S3 documents vendored with SHA-256 checksums.
- Five Terraform resource documents pinned to provider **v6.66.0**, commit
  `351a07f09bffcde77bddcc35060e3da3e9a591ee`.
- Three AWS S3 guidance documents stored as dated, content-addressed snapshots.
- JSON Schema 2020-12 contracts for Document, Evidence, Chunk, EmbeddingConfig,
  and the retrieval benchmark.
- Fifteen stable evidence labels bound to actual source sections.
- Fifteen benchmark questions: five direct, four paraphrased, three cross-section,
  and three out-of-corpus.
- Offline integrity validation and thirty-four passing tests.
- A Markdown-aware chunker with deterministic UUIDv5 IDs and preserved fenced code.
- A pinned, hash-verified Nomic tokenizer and an offline chunk preview command.

**Local embeddings are now implemented and verified.** The installed model is
nomic-embed-text:v1.5, pinned by its full digest in config/embedding.local.json.
It produces 768-dimensional vectors. The configured 2,048-token boundary and
truncate=false behavior are verified against the local runtime. All 24 chunks
and all 15 benchmark questions have been embedded successfully.

**Milestone 1 is implemented and evaluated.** Local Qdrant stores 24 points;
serialized ingestion, profile checks, stale cleanup, and CLI search work.
The first development benchmark reaches 100% Hit@3 and 95.8% Recall@3. One
cross-source question still misses its AWS guidance; see the results report.

## Validate the foundation

Requires Node.js 22.8 or newer; Node.js 24 is recommended for this scaffold.
No model server, vector database, API key, or Python installation is required.

```sh
npm ci
npm run validate
npm test
npm run chunks:preview
```

Validation checks all source byte hashes, provenance, exact evidence selectors,
schema conformance, benchmark references, and question-class coverage. Tests
run in one Node process to work in environments that restrict child processes.

## Layout

```text
backend/
  schemas/         Document, Evidence, Chunk, EmbeddingConfig, Benchmark
  scripts/         Offline baseline validator
  tests/           Integrity and contract regression tests
  src/chunking/    Markdown parser, chunker, UUIDs, and token counter
  src/embeddings/  Digest-checked local Ollama embedding provider
  src/retrieval/   Qdrant storage, ingestion, readiness, locks, and metrics
config/            Verified local embedding and Qdrant profiles
data/
  terraform/       Immutable upstream Markdown
  aws/             Official AWS Markdown snapshots
  corpus-manifest.json
  evidence-registry.json
  tokenizers/      Pinned offline tokenizer assets
evaluation/        Fifteen-question retrieval benchmark
docs/              Public architecture, contracts, evaluation, and ADRs
frontend/          Milestone 2 placeholder
```

## Project contracts

- [Architecture and milestone status](docs/architecture.md)
- [Source, evidence, and chunk contracts](docs/ingestion-contract.md)
- [Chunker implementation and preview](docs/chunking.md)
- [Embedding identity and collection compatibility](docs/embedding-contract.md)
- [Verified local embedding setup](docs/embeddings.md)
- [Benchmark and metric definitions](docs/retrieval-evaluation.md)
- [Local Qdrant setup](docs/qdrant.md)
- [Measured retrieval results](docs/retrieval-results.md)
- [Phase 1 acceptance and gap review](docs/phase-1-review.md)
- [Corpus attribution](data/NOTICE.md)

## Run the retrieval baseline on Windows

Requires Node.js 22.8+, Windows PowerShell, and Ollama with
the pinned model. Qdrant 1.19.1 runs natively; Docker is not required.

```powershell
npm run qdrant:install
npm run qdrant:start
npm run ingest
npm run search -- "How do I enable S3 versioning?"
npm run evaluate:retrieval
```

The Qdrant executable is checksum-pinned under `.tools/`; data and logs live under
`.local/qdrant/` in the project. Back up those database files together with
`data/generated/collections/`. These directories and raw generated results are
ignored by Git. Do not copy the project while the database is writing.

`npm run ingestion:verify` performs a controlled live stale-point cleanup test.
`npm run embeddings:verify` rechecks local model behavior; no API keys are needed.

## Next task

Phase 1 acceptance and the known gap review are complete; see docs/phase-1-review.md.
The next milestone introduces local grounded generation, citations, and abstention. No generation,
SSE, React UI, application containers, or hosted deployment is implemented yet.

Repository documentation is the project source of truth; Obsidian is a personal
engineering notebook stored separately from this repository.

GitHub repository: [jrdftsd/CloudRAG](https://github.com/jrdftsd/CloudRAG).
