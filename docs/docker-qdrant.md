# Qdrant in Docker

Runs the same Qdrant 1.19.1 as the [native setup](qdrant.md), in a container. Use this when Windows Smart App Control blocks the unsigned native `qdrant.exe`; Smart App Control stays on. To run the app in Docker too, see [CloudRAG in Docker](docker-app.md). The commands here start only Qdrant, for use with `npm start`.

## Daily use

Open Docker Desktop, then run from the project directory:

```powershell
docker compose -f compose.db.yaml up -d
npm start
```

Stop Qdrant with `docker compose -f compose.db.yaml down`. The data is kept. Do not add `-v`: that deletes the stored data.

Do not use `npm run qdrant:start` at the same time. Both use port 6333. Qdrant does not start by itself after a reboot.

## First-time setup

**New computer:** with Ollama running and the pinned embedding model installed, start Qdrant and build the index:

```powershell
docker compose -f compose.db.yaml up -d
npm run ingest
```

**Existing native data:** stop native Qdrant first. Copy once, into a new empty volume, before the container first starts:

```powershell
docker compose -f compose.db.yaml create
docker compose -f compose.db.yaml cp .local/qdrant/storage/. qdrant:/qdrant/storage
docker compose -f compose.db.yaml up -d
```

Keep `data/generated/collections/cloudrag-local.json`; the app needs that profile to accept the copied data. The original `.local/qdrant/storage` is only read. After copying, the two stores are separate: later ingestion updates only the one that is running.

Check either setup with `npm run search -- "How do I enable S3 versioning?"`.

## Choices

- The image is pinned by digest, so the exact image cannot change silently.
- The port is bound to `127.0.0.1` because this Qdrant has no authentication. gRPC is not exposed; the app does not use it.
- Data lives in the Docker volume `cloudrag_qdrant-storage`. Sharing the Windows data folder into the container was rejected: Qdrant storage can be unreliable on that kind of mount, and it would risk the only copy.
- App code, `package.json` and the native scripts are unchanged. The address, `http://127.0.0.1:6333`, is the same.

## Checked on 2026-12-16

- Copied data: status green, 24 points, search returned ranked results, and the points survived `down` and `up`. The original files were unchanged.
- `/api/ready` returned `ready:true` with the default hosted profile. No answer was generated.
- New setup: ingestion into a separate throwaway container produced 24 points and the same top-five order for one query. Scores differed by less than 0.0001.

These checks cover operation, not retrieval or answer quality.
