# Local Qdrant and serialized ingestion

Qdrant 1.19.1 runs as the official native Windows executable. Its release archive
and executable SHA-256 values are pinned in config/qdrant-install.json. The
installer validates the archive hash and extraction paths before installation.
The starter verifies the executable hash and starts it hidden, bound to IPv4
loopback. It does not install a Windows service or change startup settings.

## Commands

Run from the project directory with Node.js and Windows PowerShell available:

```powershell
npm run qdrant:install
npm run qdrant:start
npm run ingest
npm run search -- "How do I enable S3 versioning?"
npm run evaluate:retrieval
npm run ingestion:verify
```

Ordinary npm tests do not require Qdrant. Ingestion, search, live verification,
and evaluation require Qdrant and the pinned Ollama model. The CLI does not
automatically load .env; use the defaults or set environment variables explicitly.
QDRANT_URL, QDRANT_COLLECTION, OLLAMA_BASE_URL, and RETRIEVAL_TOP_K are supported.
Default database endpoint is http://127.0.0.1:6333 and collection cloudrag-local.
REST/gRPC use ports 6333/6334; the native release does not bundle the web dashboard.

## Persistent files

All paths below are relative to D:\Projects\CloudRAG:

| Path | Purpose |
| --- | --- |
| .tools/qdrant-1.19.1/ | Verified native executable and archive |
| .local/qdrant/storage/ | Persistent Qdrant collection data |
| .local/qdrant/snapshots/ | Database snapshots |
| .local/qdrant/logs/ | stdout/stderr startup logs |
| .local/qdrant/pid.txt | PID recorded when this launcher starts Qdrant |
| data/generated/collections/cloudrag-local.json | Durable embedding and corpus profile |
| data/generated/collections/operation.lock | Exclusive CLI operation lock |

These files are ignored by Git. Preserve the database and durable collection
profile together. Stop database writes before copying raw storage; a proper
Qdrant snapshot is preferable for backup. Restart after a reboot with
npm run qdrant:start. The starter reuses an existing matching Qdrant version.

## Collection compatibility and readiness

The collection has unnamed vectors with 768 dimensions and Cosine distance.
Every point payload contains its Chunk record and embeddingConfigId. The durable
profile records the full embedding profile, fingerprint, endpoint, corpus version,
dataset identity, document ingestion outcomes, and state.

Opening retrieval validates the corpus files, model, tokenizer, collection geometry,
profile fingerprint, dataset identity, expected point count, and all point payloads.
A nonempty collection without its profile is not silently adopted. Queries filter
by fingerprint. A different model requires a new collection; a changed corpus
requires re-ingestion. Extra points for removed documents block readiness until
explicitly resolved; this implementation does not delete unrelated documents.

## Ingestion transaction boundaries

CLI operations share an exclusive local lock; evaluation cannot overlap an
ingestion command started through these entrypoints. External database clients
must also avoid concurrent mutation; this is not a distributed lock.

For each document: build and validate all chunks; embed every chunk; validate all
vectors; read old IDs; upsert the new points with wait=true; then delete only stale
IDs scoped to that document. The whole corpus is processed serially. The profile
becomes ready only after all documents finish and the final expected IDs match.

Embedding failure performs no point mutations. Upsert failure skips stale
cleanup. Cleanup failure marks the corpus failed and prevents normal search.
There is no multi-document database transaction; completed documents can remain
updated after a later failure. Retry ingestion to finish a failed run.

If a process crashes, operation.lock may remain. Verify the recorded process is
no longer running before removing only that lock and retrying ingestion. The
scripts deliberately do not guess whether a lock is stale.

## Verified behavior

All 24 current chunks are stored. A live test injected one synthetic obsolete
bucket chunk, confirmed it blocked readiness, re-ingested the bucket and removed
exactly that stale point, then repeated ingestion with zero stale deletions.
The collection ended with exactly 24 points. See ingestion-verification.json.
Unit tests cover embedding/upsert/cleanup failures, invalid vectors, profile and
payload mismatch, locks, filter scoping, and metric definitions.

## Environment troubleshooting

Docker Desktop startup failed on a stale sailor-ingest.sock reparse point. It was
stopped; attempts to remove that one socket failed. No Docker data, containers,
volumes, or settings were reset. The official native build avoids this blocker.
Ubuntu WSL was inspected but no Qdrant service or storage was installed there.

The starter bypasses proxy settings for its loopback readiness probe and works
with standard Windows PowerShell even when inherited module paths originate in
PowerShell 7. Native Qdrant reports that filesystem-type checks are unsupported
on Windows; actual collection writes, reads, and cleanup have been verified here.
