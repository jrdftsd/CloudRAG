# Answer-quality v11 result

**v11 did not pass.** The app got 12 of 18 everyday questions right, and it needed 16.
It also gave one misleading answer, and none were allowed. It got all 6 hard questions
right.

The run was on 2026-12-20, after
[the wrongly refused questions were fixed](wrongly-refused-questions-correction-2026-12-20.md).
Two separate read-only agents graded the same saved answers and gave all 24 the same
grade. No person has graded them: human reviewers and participants are still zero.

| Group | Right | Pass mark |
| --- | --- | --- |
| Everyday (L01 to L18) | 12 of 18 | 16, not met |
| Hard (M01 to M06) | 6 of 6 | none set |
| False or misleading answers, all 24 | 1 (L17) | 0, not met |

## What went wrong

| Question | What the app did | Cause |
| --- | --- | --- |
| L05 Are there ready-made AWS Config rules that catch public buckets? | Declined | Search returned five passages about the bucket resource, not the security guidance that names the rules |
| L06 How many zones does One Zone-IA keep data in, compared with Standard-IA? | Refused before searching | The first check is a word list, and the question uses none of its words |
| L08 We need FIPS 140-2 crypto when we hit S3 from the command line. What do we do? | Declined | The right passage was found, but "command line" was read as a request for a command |
| L09 Which version does a normal request get, and how do I ask for an older one? | Answered with general versioning text | Search missed the passage that answers both parts |
| L10 Simplest Terraform for a private, versioned bucket, no lifecycle rules | Gave the right example after a long lifecycle one | The model chose an example the user had ruled out |
| L17 How do I clean up failed multipart uploads with a lifecycle rule? | Answered with a general lifecycle passage | The model should have declined. The passage never mentions uploads |

L10 is a partial. The other five are failures.

**There isn't one main cause this time.** In v10, five of six failures came from the
first check. Here that check caused one. Search missed the right passage twice, the
command check misread one question, and the model chose badly twice.

**L17 is the most serious.** The quote is accurate, but offering it as the answer
suggests that versioning with lifecycle rules would clean up the uploads. v10 had no
misleading answers.

## What worked

- All six hard questions passed, including every request to leave something out.
- Six of the seven questions the app should decline were declined without other text.
  L14, L16 and L18 were stopped by the first check and L15 by the command check, so only
  M05 and M06 show the model recognizing a gap after a search.
- Every quoted passage matched its source.

## How to read the score

This is one run of 24 questions. v10 scored 13 of 18 and 5 of 6 with the same format and
pass mark, but with different questions. The two scores are close, so they don't show
that the app got better or worse overall.

v11 doesn't test the six questions that were fixed after v10, because repeats were
removed. It shows that other everyday questions still fail, for more varied reasons.
Its answerable questions use 9 of the 15 sections. None needs the encryption sections,
and none asks about a live bucket.

## The run

- All 24 questions ran once, in order, with no errors or retries. The app, its settings
  and its sources matched the lock before and after.
- The first attempt to start used a run name that v10 had already taken. The tool refused
  it before reserving the run or sending anything, so a new name was used.
- All 538 offline checks of the saved run passed. They cover files, quotes and timing,
  not whether an answer is right.
- 18 questions reached the model, using 38,534 input and 341 output tokens. That is
  about 1.6 US cents at the prices recorded in [hosted inference](hosted-inference.md).
- Those 18 took 1.8 to 4.6 seconds, with a median of 2.4 seconds. This isn't a measure
  of typical speed.

## Records

[Questions](../evaluation/answer-acceptance-v11.json),
[rules and pass mark](answer-quality-acceptance-v11.md),
[lock](../evaluation/answer-acceptance-v11.lock.json),
[source check](answer-quality-acceptance-v11-source-check-2026-12-20.json),
[checks before the lock](answer-quality-acceptance-v11-offline-checks-2026-12-20.json),
[original run](answer-acceptance-v11-results-v11-agent-review-2026-12-20-1.json),
[offline check of the run](answer-acceptance-v11-capture-audit-v11-agent-review-2026-12-20-1.json),
[grader A](answer-acceptance-v11-agent-grades-a-v11-agent-review-2026-12-20-1.json),
[grader B](answer-acceptance-v11-agent-grades-b-v11-agent-review-2026-12-20-1.json) and
[combined grades](answer-acceptance-v11-grades-v11-agent-review-2026-12-20-1.json).

Both graders' full sheets are saved as they returned them. The lock and run also left
one-time records ([lock](answer-acceptance-v11-freeze-reservation-2026-12-20.json),
[run](answer-acceptance-v11-capture-reservation-2026-12-20.json)).

## Next

The app wasn't changed in this task. If these results lead to a fix, v11's questions
become known test cases, and measuring the fixed app needs a new set.
