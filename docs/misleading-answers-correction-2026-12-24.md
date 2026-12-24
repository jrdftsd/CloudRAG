# Misleading answers: correction

[v12](answer-acceptance-v12-agent-review-2026-12-23.md) failed because two answers were
misleading and none were allowed: P07 and P14. This change fixes both and looks again at L17
from v11. v12 keeps its result of 16 of 18 everyday and 6 of 6 hard questions. Its questions
are now known test cases, so they can't show how good the changed app is.

## Causes

- **P07** (are four unset public access settings on or off?) had two. Search ranked the
  passage with the defaults sixth, and only five are kept. The model then chose an example with
  every setting on instead of declining.
- **P14** (a Nextcloud question) got S3 passages, and nothing noticed they were about another
  product.
- **L17** (failed multipart uploads) has been declined before the model since the v11 fixes,
  but other wording for the same problem still got wrong passages.

In all three, the quotes were accurate but didn't answer the question. The app checked quotes,
not whether they answered anything.

## What changed

**Resources named in plain words** (`document-scoped-context-1.5.0`, in
[answerContext.js](../backend/src/generation/answerContext.js)). Writing "public access block"
now fetches that resource's documentation, as writing its Terraform name already did. The name
needs at least two words. It never takes the place of a document that was already fetched.

**Examples and unset values** (`answer-check-1.2.0`, in
[answerCheck.js](../backend/src/generation/answerCheck.js)). If a question asks about a default
or a setting left out, and the model chose only example code, the app declines. Questions that
ask for code are not affected.

**A check on every answer** (same file). A second OpenAI request asks whether the chosen
passages answer the question. If they don't, the app declines.

- If the check fails or gives no clear verdict, the app shows an error, never an unchecked answer.
- It is skipped when the app has already declined, or is reusing an answer that passed.
- It sends the question and the chosen passages, which OpenAI already received in the first
  request.
- Only the verdict and token counts reach the browser. The model's own explanation doesn't.
- It runs only with the OpenAI profile. In a free trial of the final wording on 34 saved answers,
  local Qwen 7B refused 18 of 24 good ones.

## What didn't change

- The model, the first request's prompt, the documents, the index and the original top-five
  ranking
- The limits on extra passages: two documents, three passages each, four in total
- The first check, its 0.60 floor, and the command, live-state and provider-version checks
- The three review tools, the screens, the server and Docker

## Trial of the check

The check was tried once on the hosted model before it was built, at commit `6f35908`. The pass
marks were set first. [The full trial](answer-check-trial-2026-12-24.json) is saved unchanged.

| Pass mark | Result |
| --- | --- |
| Catches P07, P14 and L17 | Caught all three |
| Refuses at most 2 of 79 good saved answers | Refused 1 (F15) |
| Refuses at most 1 of 15 new answerable questions | Refused 0 |

- The model wrongly answered 4 of 15 new questions the documents don't cover. The check stopped 3.
- It accepted 1 of the 10 bad saved answers, a question about another provider version. The app
  already declines that question earlier.
- One new question was swapped before the run, because an older check refuses it before the model.
  It is listed under Limits.
- It used 138 requests, for about 6.3 US cents. The check itself took about 2.4 seconds (median).

## Development run

30 questions went once through the finished app and the hosted model on 2026-12-24, at commit
`cbc9ee9`: 11 known and 19 new. It used 50 requests, for about 3.3 US cents. The author compared
each answer with its source, so this isn't an independent review or a score.
[The full run](misleading-answers-development-run-2026-12-24.json) is saved unchanged.

| Questions | Result |
| --- | --- |
| 18 the documents answer | 15 answered correctly, 3 declined |
| 12 the documents don't answer | 10 declined, 2 misleading answers |

- P07 is answered with the four definitions that say `false`. P14 and L17 are declined.
- **Both misleading answers are about failed uploads.** X05 ("big uploads that failed halfway")
  got versioning passages. V04 ("my multi-gig upload keeps dying and leaves pieces behind") got
  `force_destroy`, which deletes every object when the bucket is destroyed. The check accepted both.
- F15 (code to keep old copies), U02 (the value that pauses versioning) and U09 (code that deletes
  files under `tmp/`) were declined because search missed the right section. Before this change,
  F15 was answered with a pointer to the right resource and no code.
- Questions that reached the model took 4.3 seconds (median) and at most 7.4.
- The run used `answer-check-1.1.0`. The code review then found that the example rule could refuse
  plain requests such as "Terraform for a bucket with encryption by default", or wording such as
  "not specific". `answer-check-1.2.0` fixes that. The second request didn't change, and the fixed
  rule gives the same result on every question in the run.
- Docker wasn't running, so search ran in memory over the same passages with the same embedding
  model.

## Limits

- L17 is only partly fixed. Its answer is in the pinned Terraform file, but that section isn't
  indexed. Indexing it needs the owner's approval and an index rebuild, so it is a separate task.
- The check is the same model judging its own choice, and it can be wrong both ways.
- The local profile has no such check, so it can still give answers like P14's.
- "Will turning on block_public_policy remove the public policy that is already on my bucket?" is
  refused although the documents answer it. The live-state check mistakes it for a question about
  a real bucket. This was already so before this change.
- The token count on the page covers only the first request.
- Costs are estimates from token counts and assumed prices.

## Checks

- `npm run validate`, `npm test` (392 tests) and `npm run build` pass.
- 322 saved questions were compared before and after, with the real embedding model, an in-memory
  search and no paid model. Seven get extra passages and two get the same passages in another
  order. None lost a passage or is newly refused before the model.
- Of 301 saved answers, the example rule declines two: P07 and I17 from v9. Both were bad.
- `npm test` can hide a test file that crashes while loading and still report success. That
  happened during this work: three new tests hadn't run. They were fixed and pass. Run
  `node --test backend/tests/*.test.js` as well, which reports such a crash.
