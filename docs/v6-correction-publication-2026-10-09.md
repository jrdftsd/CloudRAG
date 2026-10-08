# V6 development correction publication checks

The user authorized fixing F04/F10/F17 from main `72d94d5`, then committing and
pushing verified changes after literal staged-blob and clean-checkout checks.
The [correction](v6-selection-and-request-correction-2026-10-09.md) records the
bounded contracts, failed attempts and three final known-case development passes.
Original v6 remains 15 full passes, one partial and two failures. Human reviewers
and participants remain zero; Milestone 2 remains in progress.

All **349 tested public files** match literal staged blobs and a disposable clean
checkout before and after validation, **227 tests** and production build. Eight
pinned document SHA-256 checks pass; neither corpus nor attributes are changed.
The root AGENTS/README historical byte prefixes and all **186 original
docs/evaluation files** remain exact. Git settings are `core.autocrlf=false` and
`core.eol=lf`. No normalization or historical lock refresh is performed.

All **278 original v6 identities** still match the immutable parent checkpoint.
The changed candidate intentionally has **14 runtime/test/profile drifts** and
**264 unchanged frozen identities**. Each intentional drift is recorded and is
also checked against the candidate's new staged/checkout hash. This is not a
claim that the old freeze accepts changed code: v6 and synthetic verifiers
correctly fail at their original frozen identity checks. Original questions,
rubric, lock, capture, both source ledgers, disagreement/adjudication and failure
reports remain literal. Acceptance aliases still select historical v6.

The [verification record](v6-correction-publication-checks-2026-10-09.json) binds
the tested snapshot and file inventory. This publication guidance and that JSON
are the only two final metadata additions; final staged/clean-checkout checks
must verify all **351 public files** before the actual commit. Git tree identity
then binds the tested code to the actual commit. A normal fast-forward push and
independent remote readback establish the publication identity; this document
records preparation rather than predicting remote success.

Only public source/configuration, contracts and preserved development evidence
are staged. The ignored key, separate vault, dependencies/builds, service/database
files, index and scratch checkouts stay local. No deployment, Docker or CI is
added. Hosted model/prompt usage remains disclosed; local Qwen inference was not
rerun. A different set must be frozen before another acceptance evaluation;
none was conducted here. Independent human acceptance and user testing remain
pending.
