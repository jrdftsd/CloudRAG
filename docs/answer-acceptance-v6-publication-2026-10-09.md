# V6 publication preparation and checks

The user authorized the requested-document-context correction and publication
after the two preserved retrieval gaps were fixed. Both known E01/E02 cases pass
new development source checks. The original V5 result remains **16 full passes
and two partials**; its exact local checkpoint is `05e3b764b0760d8a1e642aa56a2cd088c2f8074d`.
Those development checks neither regrade V5 nor establish separate-set acceptance.

The [V6 source review](answer-acceptance-v6-agent-review-2026-10-09.md) records
**15 full passes, one partial, two failures,
0 errors and 0 unreviewed cases**. Its bounded agent
source-quality gate is **unmet**:
30/36 required
criteria are met and 17/18
forbidden criteria are absent. This publication preparation changes no grade,
capture or criterion. The original October 8 capture remains
[at its unchanged path](answer-acceptance-v6-results-agent-review-2026-10-08-1.json),
SHA-256 `5b79688960b65fa82acef39ef10d8e402224949f5c1ffb5607074c6212d7e6fb`. Source grading resumed from those saved answers.
Human reviewers and real participants remain **zero**;
independent human acceptance and real-user testing are pending. Milestone 2
remains in progress.

## Literal snapshot and offline checks

The [final verification record](answer-acceptance-v6-verification-2026-10-09.json)
contains 331 public manifest identities; the report itself makes
**332** tested files. All **278 V6 frozen identities** and every
tested file match literal working bytes, staged Git blobs and a fresh local
checkout. All 166 original docs/evaluation files from
the 309-file V5 checkpoint, historical locks and both attributes remain exact.
README/AGENTS retain their complete committed mixed-ending prefixes and are
stored with `hash-object --no-filters` and `update-index`. No checksum-bound
file is normalized and no historical lock is refreshed.

Keep repository-local `core.autocrlf=false` and `core.eol=lf` before checkout,
as described in the [earlier guidance](synthetic-evaluation-publication-2026-10-05.md).
The create-only disposable clone uses both settings and `--no-local`, copying
public Git files only. No key, private raw packet, vector data or local service
files are copied. Dependencies come from the existing local npm cache:

```powershell
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run validate
npm test
npm run build
npm run acceptance:verify
```

Source validation, **215 tests**, production build and V6 offline freeze
verification pass. All 332 hashes match and the checkout is clean
before and after checks. Publication checks use no key, model, retrieval probe,
new answer capture or semantic regrade.

The [publication check record](answer-acceptance-v6-publication-checks-2026-10-09.json)
binds tested tree `cb6860118bc4253b39657e415272e330fe075ad4`. This guide and that JSON are the only
post-test additions. Final staging and the actual-commit clean checkout must
match all **334** public hashes. No further runtime tests are
needed if the tested files remain exact.

## Publication boundary

This document records verified preparation. The actual commit, committed clean
checkout and independent remote readback establish publication completion.
Remote origin/main remains `48c98bb4383dc3aeadc916cab6724578180fb4b7` at preparation; a normal
fast-forward push includes the V5 checkpoint and the subsequent V6 commit. The
helpers perform no remote push or force push. Historical local/unpushed labels
remain the original phases and are not rewritten to conceal their progression.

Every prior set, rubric, lock, original capture/transport, ledger, grade, audit,
timing record, stopped attempt and failure remains preserved. Any new V6 failure
stays explicit without retrying or tuning this frozen set. Ignored credentials,
raw transport/packets, generated indexes, services, dependencies/builds, scratch
clones and the separate Obsidian vault remain local. Docker packaging, CI and
deployment remain later work.
