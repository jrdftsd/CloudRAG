# Failed uploads: correction

People who asked how to clean up failed or unfinished S3 uploads got misleading answers. The
answer was in the pinned Terraform file all along, but that section wasn't indexed. It is now.
This finishes L17, which
[the last correction](misleading-answers-correction-2026-12-24.md) fixed only partly.

The three known questions are X05 (called K1 here), V04 (K2) and L17 (K3). They are test cases,
so they can't show how good the changed app is.

## What changed

**The missing section is indexed.** `S3_LIFECYCLE_ABORT_MULTIPART` covers the
`abort_incomplete_multipart_upload` block, whose `days_after_initiation` sets when S3 drops an
unfinished upload. The app now has 16 evidence labels and 25 chunks, up from 15 and 24. The
pinned file itself didn't change. The owner approved the new label and the index rebuild.

**Only cleanup questions count as covered** (`subject-request-1.1.0`, in
[subjectRequest.js](../backend/src/generation/subjectRequest.js)). The new section says nothing
about part size, speed or resuming an upload. Questions about those are still declined, as before.

**`force_destroy` is not offered for clearing uploads** (`source-selections-1.8.0`, in
[unfinishedUploads.js](../backend/src/generation/unfinishedUploads.js)). That setting deletes every
object along with the bucket. It is still offered when the question names it, or is about deleting
or emptying the bucket, even if unfinished uploads are what blocks the deletion.

**Old-version questions keep their example** (`document-scoped-context-1.6.0`, in
[answerContext.js](../backend/src/generation/answerContext.js)). The app adds at most three
passages from one document, and the new section was taking the place of the example. It is no
longer added to questions about removing old versions, unless they also mention uploads. If the
original search finds it, it stays.

## What didn't change

- The models, prompts, pinned documents, chunking and passage limits
- The answer check, the 0.60 floor, and the command, live-state and provider-version checks
- The three review tools, the server and Docker. On the page, only the count of evidence sections
  changed.

## First development run

20 questions went once through the app, the rebuilt index and the hosted model on 2026-12-24, at
commit `9b5ba00`. It used 31 requests, for about 1.8 US cents. The author compared each answer with
its source, so this isn't an independent review or a score.
[The full run](failed-uploads-development-run-2026-12-24.json) is saved unchanged.

18 of the 20 came out as expected, but **four of the five pass marks were missed**:

| Pass mark, set before the run | Result |
| --- | --- |
| No answer about uploads quotes `force_destroy` | Missed: K2 did |
| No misleading answers | Missed: K2 |
| All 3 known questions quote `days_after_initiation` | Missed: 2 of 3 |
| At least 5 of 6 other upload questions quote it | Met: 6 of 6 |
| All 5 questions on other topics stay right | Missed: 4 of 5 (S07) |

- **K2** ("my multi-gig upload keeps dying and leaves pieces behind") had the right section but
  got `force_destroy`, and the answer check accepted it. The app gave the same wrong answer before
  this change.
- **S07** (removing old versions after 90 days) was declined by the answer check. The new section
  had replaced the example among its passages.
- All six questions the documents don't cover were declined.
- Answers took 4.7 seconds (median) and at most 8.7.

The last two fixes above came from these misses. **They haven't been tried with the hosted model.**
Tests show what the model is offered now, not what it will choose.

## Comparison with the old app

340 saved questions were compared with `main`, using the real embedding model, an in-memory search
and no paid model.

- None changed between refused and accepted before the model, and none crosses the 0.60 floor.
- 37 now get the new section in place of another passage.
- 221 have saved answers. Every passage those answers quoted, and that `main` still offers, is
  offered here too.
- Three lose the old-versions example (C15, E06 and H03). None asks to remove old versions, and
  none of their saved answers used it.

## Limits

- The upload rule is a word list. "My laptop slept mid upload and now there is junk in S3" isn't
  recognized, so `force_destroy` could still be offered there.
- Adding "without `force_destroy`" to a question still shows that setting, because the app always
  includes settings that a question names. This was already so.
- The section says when S3 drops an unfinished upload. It doesn't explain what is billed or how to
  find such uploads.
- The Docker app needs `docker compose up -d --build` after the merge. Until then it expects the
  old index and will probably report that it isn't ready. To go back, run `npm run ingest` from the
  old version.
- The next evaluation's lock should record the three new rule versions.

## Checks

- `npm run validate`, `npm test`, `node --test backend/tests/*.test.js` (402 tests each) and
  `npm run build` pass.
- The live index was rebuilt once and reported 25 points. The last two fixes don't need another
  rebuild.
- One older test changed. It replays L17 as saved by `source-selections-1.7.0`, when
  `force_destroy` was still offered. It now expects that one difference, and no other.
