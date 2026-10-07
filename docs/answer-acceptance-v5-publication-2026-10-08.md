# V5 local checkpoint preparation and publication checks

The user authorized correcting the two V5 retrieval gaps and publishing after
successful correction. This separate local checkpoint first preserves the exact
evaluated V5 snapshot in Git history. The [original source review](answer-acceptance-v5-agent-review-2026-10-06.md)
retains **16 full passes and two retrieval/context partials**: E01 lacks the whole
base-bucket example; E02 lacks the tags/default_tags precedence definition.
The fixed 18/18 source-quality gate remains unmet: **34/36 required** criteria
are met and **18/18 forbidden** criteria are absent. Human reviewers and real
participants remain **zero**; independent human acceptance and real-user testing
are pending. Milestone 2 remains in progress.

## Exact V5 snapshot

The [original final verification record](answer-acceptance-v5-verification-2026-10-06.json)
binds 306 public files; that record itself makes the tested inventory **307**.
The V5 lock retains all **255 literal frozen identities**. Every tested file
matches its saved SHA-256 in the working tree, staged Git blobs and a disposable
clean checkout. Concurrent V6 drafts are excluded. All original locks, captures,
ledgers, grades, audits, stopped attempts and historical failure reports retain
their literal bytes. No lock is refreshed and no V5 capture is retried or regraded.

The parent is `48c98bb4383dc3aeadc916cab6724578180fb4b7`. Nine original files intentionally differ:
the observation-request 1.1.0 correction, evaluation workflow/tests, package
aliases and appended root notes. The other 278 original files remain exact.
README/AGENTS retain their mixed-ending committed prefixes and are stored as
literal blobs using `hash-object --no-filters` and `update-index`. Attributes
and vendored source bytes are unchanged; no frozen bytes are normalized.

Keep repository-local `core.autocrlf=false` and `core.eol=lf` before checkout,
as required by the [earlier publication guidance](synthetic-evaluation-publication-2026-10-05.md).
The disposable clone uses both settings and `--no-local`. It contains public
Git files only, with no key, raw private packets, vector data or local services.

## Verified preparation

The clean checkout uses the existing local npm cache. These offline checks pass:

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run validate
npm test
npm run build
npm run acceptance:verify
```

Source validation covers eight pinned documents, fifteen evidence labels and
fifteen retrieval questions. All **194 tests**, production build and V5's
18-case/54-criterion/255-file offline verification pass. The checkout is clean
and all 307 file hashes match before and after checks. No key, inference,
Ollama/Qdrant evaluation or new semantic grading is used for this checkpoint.
The original 234 mechanical checks and both 3/3 routing diagnostics remain
separate from the two unmet required facts.

The [checkpoint verification record](answer-acceptance-v5-publication-checks-2026-10-08.json)
binds tested tree `184a4015ec6198b30822aa1cf31ff8e0c5363962`. This guide and that JSON are the only
additions after the tested snapshot. Final staging and the actual-commit clean
checkout must match all **309** public-file hashes, including those two metadata
files. No further runtime tests are needed if the tested 307 files remain exact.

## Local checkpoint and later publication

This document records verified preparation for a local checkpoint. The actual
local commit and clean-checkout receipts establish preservation in Git history.
No remote push is performed in this preparation. Final authorized publication
to origin/main follows successful retrieval correction and a different set frozen
before evaluation of the changed candidate. The original V5 set then remains
development regressions; its historical 16-pass/two-partial result cannot improve
through those checks.

The original reports' local/uncommitted/unpushed labels describe their
pre-checkpoint phase and are intentionally preserved. The later Git commit
establishes the checkpoint without rewriting those original reports or hashes.
Ignored credentials, raw transport/packets, generated indexes, local services,
dependencies/builds, scratch clones and the separate Obsidian vault remain local.
Docker packaging, CI and deployment remain later work.
