# Milestone 2 checkpoint publication checks

The user authorized committing and pushing the verified Milestone 2 state on
2026-10-04. This checkpoint includes the app, bounded S3 review workflows, tested
profiles, pinned tokenizer assets/licenses, and preserved development and v1–v3
evaluation evidence. Milestone 2 remains in progress; independent human acceptance
and real-user testing remain pending with zero human reviewers and participants.

## Exact bytes in Git

The acceptance freezes bind literal file bytes and contain both LF and CRLF.
Git's previous automatic text conversion could change those bytes when staging
or checking out files. `.gitattributes` now disables that conversion for backend,
config, data, docs, evaluation and package manifests. Existing frozen files and
all three locks retain their original bytes; no lock was refreshed.

All 99 v3 frozen files match their recorded SHA-256 hashes both in the staged Git
blobs and in a fresh local Git checkout with `core.autocrlf=true`. Some existing
tracked files acquire byte-only Git changes so the stored version matches the
already evaluated working file. This changes storage policy, not inference,
corpus content, chunking, model, prompt or the frozen quality criteria.

## Fresh-checkout verification

A new local checkout of the staged snapshot was created without credentials,
node_modules, vector data, raw capture packets or builds. Dependencies were
installed from the local npm cache, using the pinned lockfile:

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run validate
npm test
npm run build
npm run acceptance:verify
```

All checks passed: eight pinned documents, 15 evidence labels and retrieval
questions, **135 tests**, production build, and v3's **18 cases/52 criteria/99
frozen files**. Verification requires public files and installed dependencies;
it does not require a key, inference, Ollama/Qdrant, an ingested index or ignored
review packets. V1/v2 correctly retain current-code drift. No new answer capture
or semantic regrade was performed for publication.

A targeted publication review checked import/dependency completeness, tokenizer
assets/licenses, credential-shaped literals, ignore rules and current/historical
report bindings. It found no unresolved credential literals; the detected test
assignments are synthetic fixtures. This is a publication check, not a full
security assessment. See the [v3 report](answer-acceptance-v3-agent-review-2026-10-04.md)
for the separately frozen source grades and their limits.

## Public and local state

The commit includes public code, configurations, sources and evidence reports.
The ignored `.env.local`, local tools/services, generated vector data, raw
evaluation directories, scratch files, node_modules and build outputs remain
local. The Obsidian vault is separate from this repository. A repository push
does not back up those local artifacts or supply a key/index to another checkout.
Existing local artifacts remain intact.

The configured destination is `origin/main` in
[jrdftsd/CloudRAG](https://github.com/jrdftsd/CloudRAG). The remote was fetched before
staging, and the local base matched it. Publication uses a normal fast-forward
push. Commit and remote readback provide the final publication identity; this
document records the verified preparation rather than predicting push success.
Docker, CI and deployment remain later work.
