# Request-policy correction publication checks

The user authorized pushing the verified Q12/Q14 corrections on 2026-10-05.
The [correction contract](answer-request-policy-correction-2026-10-05.md) records
two known-failure development passes; the original broader evaluation remains
28 full passes and two failures. Human reviewers and participants remain zero,
independent human acceptance is pending and Milestone 2 remains in progress.

## Literal staged bytes and clean checkout

The correction verification record binds current working-file hashes, including
root metadata previously stored with different line endings. `text=auto` would
clean README/AGENTS to LF on normal staging. The already tracked `.env.example`
and `.gitignore` also have local CRLF/mixed bytes while their parent blobs use LF.
Their contents were not changed by the correction.

These four root files are stored directly as literal Git blobs. README/AGENTS
include the authorized correction appendices; `.env.example` and `.gitignore`
receive byte-only storage changes. The environment example contains placeholders,
and the real `.env.local` remains ignored and excluded. No attribute file or
historical lock is changed, and no working file is normalized.

Use the existing required checkout configuration from the
[earlier publication guide](synthetic-evaluation-publication-2026-10-05.md):
`core.autocrlf=false` and `core.eol=lf` must be set before checkout. A disposable
local clone with those settings preserves all **268** initial staged file hashes,
including these four metadata blobs, and starts clean. The original correction
record's `beforeSha256` fields describe local-start bytes; they are not uniformly
the published parent's blobs. Publication checks compare Git blobs directly.

## Preserved evaluation history

All four original acceptance/synthetic lock files retain their SHA-256 identities.
V1/v2 retain their previous drift. V3's 99-file and synthetic's 243-file freezes
now differ only at three additional intentional paths: `commandRequest.js`,
`service.js` and `commandRequest.test.js`. Their verifiers correctly fail with
`Frozen identity changed: backend/src/generation/commandRequest.js`.
This rejection records the changed candidate; the locks are never refreshed.
Original question sets, captures, source ledgers, grades, audits, timing, model/
prompt, corpus and embedding identities remain intact.

The successful new capture, both stopped attempts, development grades and
correction checks are stored with exact working bytes. All 259 current hashes
in the correction record match staged blobs. A targeted separate agent review
also verifies imports, artifact bindings and absence of credential-shaped
literals/private paths in the publication files. This is a publication check;
it adds no inference or semantic regrading.

## Verified snapshot

Pinned dependencies were installed from the local npm cache in the disposable
checkout, with install scripts disabled. Source validation, **170 tests** and
production build pass there. Both old offline verifiers reject the expected
runtime identity change. The checkout contains no server key, ignored raw
captures, generated vector index, local tools/services or private vault.

The [verification record](answer-request-policy-publication-checks-2026-10-05.json)
binds the tested tree and disposable snapshot. This guide and verification JSON
are the only additions after that tested tree; final staging/checkout checks
must preserve every tested file. A normal fast-forward push publishes the final
commit to `origin/main`; Git history and independent remote readback establish
completion. Work is already on main, so no separate branch merge is needed.

The vault is updated separately after publication and is not pushed. Docker, CI
and deployment remain later work. The next quality step is a different frozen
question set and criteria bound to the changed request protocols.
