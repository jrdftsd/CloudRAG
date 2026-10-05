# Synthetic evaluation checkpoint publication checks

The user authorized committing and pushing the unchanged-app synthetic evaluation
checkpoint on 2026-10-05, before correcting its two failures. The
[source review](synthetic-task-evaluation-v1-agent-review-2026-10-05.md) retains
28 full passes and two failures across 30 frozen tasks. Publishing the evidence
does not pass its 30/30 quality gate or accept Milestone 2. Independent human
acceptance remains pending, with zero human reviewers and participants.

## Literal byte storage

The original synthetic lock binds 243 literal files, including root
`.gitattributes` and ten frontend files. The root attribute file is 351 LF bytes.
The evaluated `frontend/src/review.css` has 3,110 bytes with mixed LF/CRLF; the
older checkpoint stores its logically equivalent 3,108-byte LF form. A default
Windows checkout can change those hashes even though displayed text is equal.
The earlier report correctly retained that publication limitation.

The new [frontend attribute file](../frontend/.gitattributes) disables text
conversion for frontend storage, including itself. It is additional publication
policy outside the checkpoint-anchored frozen inventory. The existing frontend
working files remain unchanged; the CSS Git blob now stores the exact bytes that
were evaluated. Root `.gitattributes`, the synthetic lock and every historical
lock remain byte-identical. Backend, corpus, configuration, model/prompt,
retrieval/index and runtime behavior remain unchanged.

The root attribute file is itself frozen and cannot be edited to add a self-rule.
Consequently this new freeze requires explicit Git checkout configuration:

```powershell
git clone -c core.autocrlf=false -c core.eol=lf git@github-jrdftsd:jrdftsd/CloudRAG.git CloudRAG
```

Git installs these repository-local settings before checkout. Use both values;
`core.autocrlf=false` alone can leave native Windows CRLF checkout behavior.
For an existing checkout, set the same local values before Git writes tracked
files. Already converted files still need their original literal bytes recovered
from Git; never refresh the lock or normalize files to conceal a mismatch.
Default `core.autocrlf=true` is not compatible with this synthetic freeze because
it converts the frozen root attribute file. This is a documented configuration
requirement, not a claim that arbitrary checkout settings preserve the freeze.

## Verification of the staged snapshot

All 243 synthetic frozen files and 99 v3 frozen files must match their SHA-256
identities in the staged blobs and a fresh local Git checkout. The synthetic
checkpoint proofs still refer to the original commit
`95b96acf68ecd57f79fece9bf1fe3233f0c2dcf8`, which remains in history. The original
source ledgers, capture, criteria, audit and timing records are not regenerated
or regraded for publication.

A disposable local checkout of the staged snapshot uses `--no-local` and the
explicit settings above. It receives public tracked files only; dependencies
come from the existing local npm cache:

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run validate
npm test
npm run build
npm run acceptance:verify
node backend/scripts/syntheticTasks.js verify
```

The separate [verification record](synthetic-evaluation-publication-checks-2026-10-05.json)
records the tested tree, frozen blob/checkout hashes, source validation, 152 tests,
production build and both offline freezes. None of these publication checks
requires a key, inference, Ollama/Qdrant, raw reviewer packet or vector index.
V1/v2 retain historical drift; no old lock is refreshed.

## Publication boundary

The public checkpoint includes the set, workflow/tests, frozen lock, original
results, ledgers, reconciliation, preparation, audit and timing reports, plus
publication guidance. A targeted read-only publication check verifies imports,
dependencies, artifact bindings and credential-shaped literals. It is not a full
security assessment and does not change semantic grades.

The ignored server key, raw packets/captures, generated indexes, local service
files, dependencies/builds and scratch checkout remain local. The Obsidian vault
is separate and is not pushed. A Git push is not a backup of those private/local
artifacts. No frontend key or environment access is introduced.

Publication uses a normal fast-forward push to `origin/main` in
[jrdftsd/CloudRAG](https://github.com/jrdftsd/CloudRAG). The remote is fetched and
compared before committing; final commit and remote readback establish the
published identity. Work is already on `main`, so no separate branch merge is
needed. This document describes verified preparation; Git history and the final
readback provide completion evidence.

Next proposed runtime work remains the two bounded corrections followed by a
different pre-evaluation freeze. Docker, CI and deployment remain later work.
