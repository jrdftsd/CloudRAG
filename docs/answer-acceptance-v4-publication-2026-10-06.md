# V4 evaluation checkpoint publication checks

The user authorized pushing the completed v4 evaluation on 2026-10-06.
The [source-review report](answer-acceptance-v4-agent-review-2026-10-06.md)
retains **18 full passes**, **36 required met** and **18 forbidden absent**.
The separate intended observation-policy diagnostic is **2/3**: D16 correctly
abstains after retrieval/model selection. Publication changes neither grade nor
routing behavior. Human reviewers and participants remain zero; independent
human acceptance and real-user testing remain pending. Milestone 2 remains in
progress.

## Literal staged bytes and clean checkout

The v4 lock binds **233 literal file identities**, including the question set,
rubric, blank ledger, evaluation workflow, published unchanged app, both request
protocols, corpus/configuration, frontend, attributes and historical evidence.
All 233 match staged blobs and a disposable clean Git checkout.

The initial staged snapshot contains **285 public files**: the 270-file parent
checkpoint plus fifteen v4 files. Only five original files differ: evaluation
workflow/tests, package aliases and appended README/AGENTS. All 71 generation,
retrieval, server, review, frontend, configuration and corpus paths retain their
published bytes. All four historical locks and original failure evidence remain
unchanged; their verifiers continue to expose earlier runtime/workflow drift.

Normal root metadata staging can clean historical CRLF/mixed prefixes under
`text=auto`. README/AGENTS are stored directly as literal blobs using
`hash-object --no-filters` and `update-index`; their original committed prefixes
remain exact. New append bytes use LF. No attributes, frozen file, source bytes
or historical lock are normalized or refreshed. Unchanged environment example
and ignore-file blobs are not restaged.

Keep repository-local `core.autocrlf=false` and `core.eol=lf` before checkout,
as required by the [earlier publication guidance](synthetic-evaluation-publication-2026-10-05.md).
The disposable clone uses both settings and `--no-local`. Every one of the
285 staged-file hashes matches the checkout, which is clean before and after
the offline checks. No key, raw private packet, vector index or local service
files are copied.

## Verified snapshot

Dependencies were installed from the existing local npm cache with install
scripts, audit and funding notices disabled. Source validation, **179 tests**,
production build and v4 offline verification pass in that clean checkout:

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run validate
npm test
npm run build
npm run acceptance:verify
```

The historical v1/v2/v3/synthetic verifiers reject the expected changed identities.
These checks use no OpenAI key or inference and do not rerun the frozen capture.
The separately saved 216-check capture audit and source ledgers retain their bytes.

A read-only publication reviewer verifies all nine reconciled artifact bindings,
fixed criterion IDs/order and rationales, eight source SHA-256 hashes, 45 imports,
five JavaScript syntax checks, unchanged dependencies, original byte prefixes
and absence of credential-shaped/private-data literals in the publication delta.
This is a bounded publication review, not a repository-wide security assessment.

The [verification record](answer-acceptance-v4-publication-checks-2026-10-06.json)
binds the tested 285-file tree. This guide and that JSON are the only additions
after the tested snapshot. Final staging and the actual-commit clean checkout
must match all **287** public-file hashes, including those two metadata files.
No further runtime tests are needed when the tested files remain exact.

## Publication boundary

Publish by a normal fast-forward push to `origin/main` in
[jrdftsd/CloudRAG](https://github.com/jrdftsd/CloudRAG), then independently read
the remote commit and confirm a clean local tree. The fetched parent is
`22a05863dacdabf75e497550fd2980f01888076e`. Work is already on main, so no
separate branch merge is needed. This document records verified preparation;
Git history and remote readback establish publication completion.

The source-review/preparation reports' local/unpushed labels describe their
pre-publication snapshots and are intentionally preserved. The new publication
commit and this guide establish the later publication phase; do not rewrite
historical artifact hashes or locks to erase that progression.

Public files include workflow/tests, set/rubric/lock, the original complete
capture, both source ledgers, grades, audit, preparation, preservation and
publication checks. The ignored server key, raw transport/packets, generated
indexes, services, dependencies/builds, scratch clones and separate Obsidian
vault remain local. The vault is updated after verified push and is not pushed.

Next proposed improvement is the bounded early cleanup-request routing gap.
If these outputs inform a correction, preserve v4 as development regressions
for that changed candidate and freeze another set before evaluating it.
Docker, CI and deployment remain later work.
