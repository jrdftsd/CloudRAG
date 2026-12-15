# CloudRAG in Docker

One command runs the app and Qdrant. Ollama stays installed on the computer; the container reaches it at `host.docker.internal:11434`.

## Daily use

Open Docker Desktop, make sure Ollama is running, then run from the project directory:

```powershell
docker compose up -d
```

Open http://127.0.0.1:3001. Stop everything with `docker compose down`. The index is kept. Do not add `-v`: that deletes it.

After changing app code or updating the project, rebuild:

```powershell
docker compose up -d --build
```

If something fails, look at `docker compose logs app`.

## First-time setup

1. Save `OPENAI_API_KEY` in the Git-ignored `.env.local`. Compose will not start without that file.
2. Set up the index once, as described in [Qdrant in Docker](docker-qdrant.md).
3. Run `docker compose up -d`.

## Running the app with npm start instead

The app container and `npm start` both use port 3001, so use one at a time. Start only Qdrant:

```powershell
docker compose down
docker compose -f compose.db.yaml up -d
npm start
```

Stop it with `docker compose -f compose.db.yaml down` before going back to the full setup. Both setups use the same stored index.

## Choices

- **Access:** ports 3001 and 6333 are published on `127.0.0.1` only. Inside the container the app must listen on all addresses, so the image sets `CLOUDRAG_LISTEN_HOST=0.0.0.0`. Without that setting the app still listens on `127.0.0.1`, and any other value is rejected.
- **Secrets:** `.env.local` is passed when the container starts. `.dockerignore` is an allow list, so the file never reaches the build. Anyone who can use Docker on this computer can read the key from the running container.
- **Shared network:** the app uses the Qdrant container's network because the stored index profile records `http://127.0.0.1:6333` and the app rejects any other address. This keeps that check unchanged.
- **Shared files:** `data/generated` is mounted from the project so the container and host commands use the same index profile and operation lock.
- **Image:** Node is pinned by version and digest. Packages come from `package-lock.json`. The app runs as a non-root user. Development packages stay installed because the server uses `ajv`, which `package.json` lists there.
- **Provider:** the container uses the default hosted OpenAI profile. Local Qwen answers remain available through `npm run start:local`.

## Checked on 2026-12-16

- Built from scratch. The app reported ready, and all 240 synthetic review checks passed against the container.
- A question about AWS provider 5.86.0 was declined as expected.
- The owner asked one live question in the browser, "How do I enable S3 versioning in Terraform?". It was answered in 4.2 seconds with the documented `aws_s3_bucket_versioning` example and citations.
- Stopping, starting and switching to `npm start` and back all kept the index and left no operation lock.
- The OpenAI key was not found in the image's files, settings or history.
- Validation and all 300 tests passed on the host.

These checks cover operation, not answer quality. CI and deployment are not part of this step.

The `review:*verify` commands overwrite the recorded results in `docs/*-review-results.json`. Restore those files after a routine check.
