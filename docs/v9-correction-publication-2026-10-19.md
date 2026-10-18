# V9 development correction publication — 2026-10-19

The corrected candidate passes seven known-case development source checks:
**14/14 required met, 7/7 forbidden absent**. The first **six-pass/one-partial**
attempt remains intact; a material Include/same-resource correction preceded
the separately labeled final run. Both hosted captures completed without errors
or unexecuted cases. These are sole-implementer development checks, with zero
humans/participants and independent human acceptance pending. Original v9 stays
11 passes/one partial/six failures; Milestone 2 remains in progress.

All **461 tested public files** match literal staged blobs and an actual
clean single-branch checkout at **eb6d353ef9489cb86dd51d4b6d2463c35ddb9acf**, tree **eb41b7165521d3122373d23c283ce5159a52e3d7**, before and
after validation, **298 passing tests** and build. The [detailed verification](v9-correction-publication-checks-2026-10-19.json)
records all 2416 original frozen identities, eight pinned sources and 43 backup
files, the ten historical drift rejections, original artifacts, retained failed
checks and source grades. No frozen lock is refreshed. Git core.autocrlf=false
and core.eol=lf remain set before checkout; attributes and mixed bytes persist.

Only this guidance and its verification JSON follow testing, producing
**463 final public files**. Verify all actual final commit bytes in another
fresh single-branch checkout, without a key, durable index or private packet.
The final local receipt and separate independent remote readbacks establish
actual publication SHA; this document does not predict a successful push.

Eight generation modules change to selection 1.6/context 1.2/command 1.3/
observation 1.4. All other runtime bytes, prompts 3.3/3.1, profiles/models/
tokenizers, corpus/index, raw top-five/caps, frontend and deterministic review
rules remain. Strict invalid selector wire stays rejected. I15/H15 early routing
is unchanged; no local Qwen inference or re-ingestion ran. Aliases stay historical
v9/plain CLI v1; changed-candidate historical verifiers correctly reject drift.

Normally push codex/v9-development-correction, recheck remote main remains
7073ed5b3b5d346f361ac83f1c5b5e8b7ebf8439, then fast-forward and normally push main. Never force-push; preserve the
feature result and stop integration if main advances. Append the exact SHA and
both separate git ls-remote confirmations to the local vault. Human testing is
owner-deferred/unperformed; no fresh acceptance, v10, Docker, CI or deployment.
