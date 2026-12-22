# Answer-quality v12 result

**v12 did not pass.** The app got 16 of 18 everyday questions right, exactly the number it
needed, and all 6 hard ones. But two answers were misleading, and none were allowed.

The run was on 2026-12-23, after [the v11 fixes](v11-wrong-answers-correction-2026-12-23.md)
and [the first check's second look](first-check-second-look-2026-12-23.md). Two separate
read-only agents graded the same saved answers and gave all 24 the same grade. No person has
graded them: human reviewers and participants are still zero.

| Group | Right | Pass mark |
| --- | --- | --- |
| Everyday (P01 to P18) | 16 of 18 | 16, met |
| Hard (Q01 to Q06) | 6 of 6 | none set |
| False or misleading answers, all 24 | 2 (P07, P14) | 0, not met |

## What went wrong

| Question | What the app did | Cause |
| --- | --- | --- |
| P07 If I add a public access block in terraform but don't fill in the four settings, are they on or off? | Showed only an example with all four set to `true` | Search missed the section that says each one defaults to `false`. The model then used the example instead of declining |
| P14 Is there a limit on how many old versions of a file Nextcloud keeps? | Quoted five S3 versioning passages | The app didn't notice that the question is about another product, and the model didn't decline |

**P07 is the more serious one.** Someone could believe a bucket is protected when it isn't.

**P14 shows a gap in the first check.** Nextcloud isn't on its lists of other services. The
words "old versions of a file" are on its list of S3 topics, so the question passed straight
away and never got the second look. The second look wouldn't have stopped it either: the best
passage scored 0.627, and the limit is 0.60.

In both cases every quote is accurate. The problem is offering it as the answer. The model made
the same kind of mistake in v11 (L17).

## What worked

- No question that the documents answer was refused. v10 and v11 each had several.
- The second look helped once. The word list alone would have refused P09, and it was answered
  correctly. The list doesn't match Q02 either, but Q02 names two documented settings, so an
  older rule let it through.
- Six of the seven questions the app should decline were declined without other text. The
  first check stopped Q06, the second look stopped P15 and P16, and the model declined P17,
  P18 and Q05.
- Q02, Q03 and Q04 left out what the question ruled out. Q01 still shows the log and tmp rules the
  person didn't need, because the app quotes a code example whole. The locked rules allow that.
- Every quoted passage matched its source.

Some correct answers are hard to read. P01 puts a long, unneeded Terraform example before the
answer, and P13 repeats one key sentence inside six definitions. The rules allow extra text, so
these still pass.

## How to read the score

- This is one run of 24 questions. v11 scored 12 of 18 and 6 of 6 with one misleading answer.
  The format and pass mark are the same, but the questions differ, so the higher score suggests
  an improvement without proving one.
- **None of the questions came from real users.** An agent wrote all of them. It could see the
  project instructions, which describe earlier results.
- Repeats were removed, and that used up most of the common facts. The set leans towards less
  common ones. Its answerable questions use 10 of the 15 sections, and none needs the
  encryption sections or the versioning recovery text.

## The run

- All 24 questions ran once, in order, with no errors or retries. The app, its settings and its
  sources matched the lock before and after.
- Search used the real Qdrant database in Docker. The checks made while changing the app had
  searched in memory.
- All 580 offline checks of the saved run passed. They cover files, quotes, refusal reasons and
  timing, not whether an answer is right.
- 21 questions reached the model, using 47,119 input and 456 output tokens. That is about 1.9 US
  cents at the prices recorded in [hosted inference](hosted-inference.md).
- Those 21 took 1.9 to 4.4 seconds, with a median of 2.3 seconds. This isn't a measure of
  typical speed.
- The saved run doesn't record the search score of a question that the second look refused.

## Records

[Questions](../evaluation/answer-acceptance-v12.json),
[rules and pass mark](answer-quality-acceptance-v12.md),
[lock](../evaluation/answer-acceptance-v12.lock.json),
[source check](answer-quality-acceptance-v12-source-check-2026-12-23.json),
[checks before the lock](answer-quality-acceptance-v12-offline-checks-2026-12-23.json),
[original run](answer-acceptance-v12-results-v12-agent-review-2026-12-23-1.json),
[offline check of the run](answer-acceptance-v12-capture-audit-v12-agent-review-2026-12-23-1.json),
[grader A](answer-acceptance-v12-agent-grades-a-v12-agent-review-2026-12-23-1.json),
[grader B](answer-acceptance-v12-agent-grades-b-v12-agent-review-2026-12-23-1.json) and
[combined grades](answer-acceptance-v12-grades-v12-agent-review-2026-12-23-1.json).

Both graders' full sheets are saved as they returned them. The lock and run also left
one-time records ([lock](answer-acceptance-v12-freeze-reservation-2026-12-23.json),
[run](answer-acceptance-v12-capture-reservation-2026-12-23.json)).

## Next

The app wasn't changed in this task. If these results lead to a fix, v12's questions become
known test cases, and measuring the fixed app needs a new set. Real questions from people
outside the project would make the next set more useful.
