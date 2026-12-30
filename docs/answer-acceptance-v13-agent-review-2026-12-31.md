# Answer-quality v13 result

**v13 did not pass.** The app got 14 of 18 everyday questions right and needed 16. Two answers
were misleading, and none were allowed.

The run was on 2026-12-31. It is the first test of the app since
[the second answer check](misleading-answers-correction-2026-12-24.md) and
[the failed uploads fix](failed-uploads-correction-2026-12-24.md). Two separate read-only agents
graded the same saved answers and agreed on every mark. No person has graded them: human
reviewers and participants are still zero.

| Group | Right | Pass mark |
| --- | --- | --- |
| Everyday (W01 to W18) | 14 of 18 | 16, not met |
| Hard (Y01 to Y06) | 4 of 6 | none set |
| False or misleading answers, all 24 | 2 (W14, W15) | 0, not met |

## What went wrong

| Question | What the app did | Cause |
| --- | --- | --- |
| W14 If I delete a file on Wasabi with versioning on, can I still get it back? | **Misleading.** Quoted S3's recovery passages as the answer | Nothing noticed that the question is about another product |
| W15 What Terraform setting stops a Cloudflare R2 bucket from being public? | **Misleading.** Showed the S3 public access example as the answer | Same as W14 |
| W05 Can the delete rule go below a day? | Declined | The app picked the right passage, and the second check wrongly refused it |
| W13 Can the company-wide setting block public buckets in some accounts only? | Declined | Search found the first half of the right section. The answer is in the second half |
| Y02 Will our 30-day rule still delete files for good after we turn on versioning? | Declined | Search missed the AWS section that says no and explains why |
| Y03 Show the public access example, and say when a bucket should be public | Gave the example, skipped the second part and didn't say so | Search missed the AWS section with that advice, and the second check approved the incomplete answer |

The questions are shortened here. The [question set](../evaluation/answer-acceptance-v13.json) has
the full wording.

**W15 is the most serious one.** Someone could believe their R2 bucket is protected when it isn't.

**W14 and W15 repeat v12's P14, with different products.** Three steps could have stopped them:

- The first check has lists of other products. Wasabi and Cloudflare R2 aren't on them, and words
  like "versioning" and "bucket" are on its list of S3 topics, so both questions passed straight away.
- The model that picks the passages didn't decline.
- The second check is told to refuse passages about a different product. It approved both. It had
  refused P14 when that was fixed, so the fix doesn't cover every product.

**Search caused half of the misses.** For W13, Y02 and Y03 the documents have the answer, but search
didn't return all of the text needed, so the app couldn't have given a complete answer.

## How the second check did

The check ran on the 21 questions where the app had picked passages. It decided correctly on 17.

| Decision | Questions |
| --- | --- |
| Rightly approved | 13 full passes |
| Rightly refused | W13, Y02, Y05, Y06: the passages picked didn't answer the question |
| Wrongly approved | W14, W15, Y03 |
| Wrongly refused | W05 |

For Y05 and Y06 it stopped the app from offering unrelated passages. For W13 and Y02 the refusal was
right for the passages it saw, but the question still counts as a miss.

## What worked

- Five of the seven questions the app should decline were declined without other text. The model
  declined W16, W17 and W18, and the second check stopped Y05 and Y06.
- The second look did its part for W05. The first check's word list doesn't recognize the question, but
  search scored 0.661 against the 0.60 limit, so it went on. The second check then wrongly stopped it.
- The failed uploads fix held up: W06 asks about a two-day upload and was answered correctly.
- Every quoted passage matched its source.

## Scores by type of fact

The rules allowed facts that earlier questions had used, so each question was labelled before the run.
The graders didn't see the labels.

| Label | Should answer | Should decline |
| --- | --- | --- |
| `new`: no earlier question needed this fact | 1 of 1 | 4 of 6 |
| `used`: an earlier question needed the same fact | 10 of 12 | 1 of 1 |
| `corrected`: the app was changed after getting this fact wrong | 2 of 4 | none |

W05 and Y02 are both `corrected`. Fixing a fact once didn't make every new question about it work.

## How to read the score

- This is one run of 24 questions. v12 scored 16 of 18 and 6 of 6, also with two misleading answers.
  The questions differ, so the lower score doesn't prove that the app got worse.
- **It says little about facts nobody has asked about.** Only W02 is an answerable question with a
  `new` fact.
- **None of the questions came from real users.** The owner had none to share, so an agent wrote all
  of them from the documents.
- All 16 sections were needed by at least one question. In v12, 5 of 15 weren't.
- The closest call was W12. The quote gives 99.99% availability without naming S3 Standard. Both graders
  accepted it, and v13 would miss the pass mark either way.
- Before the lock, leaving out what a question excludes was changed from a forbidden item to a required
  one in Y03 and Y04. This didn't affect the result: both answers met that item.

## The run

- All 24 questions ran once, in order, with no errors or retries. The app, its settings and its
  sources matched the lock before and after. Search used the real Qdrant database in Docker.
- All 671 offline checks of the saved run passed. They cover files, quotes, refusals and timing, not
  whether an answer is right.
- The app made 45 OpenAI requests: 24 to pick passages and 21 to check them. They used 67,915 input
  and 2,452 output tokens. That is about 3.1 US cents at the prices recorded in
  [hosted inference](hosted-inference.md).
- Questions took 1.9 to 11.3 seconds, with a median of 4.8 seconds. Only Y03 took more than 10. This
  isn't a measure of typical speed.

Before the lock:

- A second agent checked every question and all 87 grading points against the documents. Its report led
  to one replaced question and clearer grading notes.
- A code review led to one change in the test tools: wait a minute after an OpenAI rate limit. No rate
  limit happened in the run.
- The owner saw all 24 questions and approved the run.
- The OpenAI key had expired and was replaced. One generic request ("Reply with OK.") then confirmed that
  billing worked. It went straight to OpenAI, not through the app, and isn't in the totals above.

## Records

[Questions](../evaluation/answer-acceptance-v13.json),
[rules and pass mark](answer-quality-acceptance-v13.md),
[lock](../evaluation/answer-acceptance-v13.lock.json),
[source check](answer-quality-acceptance-v13-source-check-2026-12-31.json),
[checks before the lock](answer-quality-acceptance-v13-offline-checks-2026-12-31.json),
[original run](answer-acceptance-v13-results-v13-agent-review-2026-12-31-1.json),
[offline check of the run](answer-acceptance-v13-capture-audit-v13-agent-review-2026-12-31-1.json),
[grader A](answer-acceptance-v13-agent-grades-a-v13-agent-review-2026-12-31-1.json),
[grader B](answer-acceptance-v13-agent-grades-b-v13-agent-review-2026-12-31-1.json) and
[combined grades](answer-acceptance-v13-grades-v13-agent-review-2026-12-31-1.json).

Both graders' full sheets are saved as they returned them. The lock and run also left
one-time records ([lock](answer-acceptance-v13-freeze-reservation-2026-12-31.json),
[run](answer-acceptance-v13-capture-reservation-2026-12-31.json)).

## Next

The app wasn't changed in this task. The results point to three separate problems:

1. **Other products.** Adding names to a list fixes only those names. W14 and W15 show that a product
   nobody listed still gets through all three steps.
2. **Search misses.** The AWS guidance on public access and on versioning with lifecycle rules wasn't
   found for W13, Y02 and Y03.
3. **The second check.** It refused a correct passage for W05 and approved an incomplete answer for Y03.

If these results lead to a fix, v13's questions become known test cases, and measuring the fixed app
needs a new set. Real questions from people outside the project would make the next set more useful.
