# Answer-quality v10 result

**v10 did not pass.** The app got 13 of 18 everyday questions right, and it
needed 16. It got 5 of 6 hard questions right. Nothing it said was false or misleading.

The run was on 2026-12-20. Two separate read-only agents graded the same saved answers
and agreed on all 24. No person has graded them: human reviewers and participants are
still zero.

| Group | Right | Pass mark |
| --- | --- | --- |
| Everyday (J01 to J18) | 13 of 18 | 16, not met |
| Hard (K01 to K06) | 5 of 6 | none set |
| False or misleading statements, all 24 | 0 | 0, met |

## What went wrong

All six failures are refusals of questions the sources answer.

| Question | The app's reply |
| --- | --- |
| J04 Can I switch versioning status back to Disabled after it's been Enabled? | Please ask about the indexed S3 bucket... |
| J05 If I keep five versions of a 1 GB file, am I paying for 5 GB or just the changes? | same |
| J07 Can I use expired_object_delete_marker and days in the same expiration block? | same |
| J08 I want old versions moved to cheaper storage first and then deleted. | same |
| J09 If sse_algorithm is aws:kms but I leave out kms_master_key_id, which key does it use? | same |
| K02 Four definitions from two resources | The retrieved documentation does not support a complete answer. |

**The five everyday failures share one cause.** Before searching, `scopeReason` in
[grounding.js](../backend/src/generation/grounding.js) declines any question that
doesn't contain "S3", "bucket", "noncurrent" or "object version". These five don't,
so the app never searched for an answer.

**K02 failed later.** The search didn't return the definitions of `bucket_namespace`
and `tags`. The app refuses to give a partial list, so it declined.

## What worked

- Every everyday question that got past the first check was handled correctly.
- All seven questions the app should decline were declined without offering other text.
  J15 and J17 were stopped by that same first check, so they don't show that the app
  would recognize those gaps after a search.
- Every quoted passage matched its source.
- Five of the six hard questions passed. They use new wording for problems found in v9.

## How to read the score

This is one run of 24 questions. The everyday questions are easier than v9's, and the
pass mark is looser than the earlier 18 of 18. The result can't be compared directly
with v9's 11 of 18, and it doesn't show whether the app improved.

In v3 to v9, all 84 questions the app should answer contained one of the words it looks
for, so those sets couldn't show this problem. Finding it is the main thing v10 adds.

## The run

- All 24 questions ran once, in order, with no errors or retries. The app, its settings
  and its sources matched the lock before and after.
- All 484 offline checks of the saved run passed. They cover files, quotes and timing,
  not whether an answer is right.
- 15 questions reached the model, using 29,559 input and 311 output tokens. That is
  about 1.2 US cents at the prices recorded in [hosted inference](hosted-inference.md).
- Those 15 took 1.8 to 9.4 seconds, with a median of 2.6 seconds. This isn't a measure
  of typical speed.

## Records

[Questions](../evaluation/answer-acceptance-v10.json),
[rules and pass mark](answer-quality-acceptance-v10.md),
[lock](../evaluation/answer-acceptance-v10.lock.json),
[source check](answer-quality-acceptance-v10-source-check-2026-12-20.json),
[checks before the lock](answer-quality-acceptance-v10-offline-checks-2026-12-20.json),
[original run](answer-acceptance-v10-results-agent-review-2026-12-20-1.json),
[offline check of the run](answer-acceptance-v10-capture-audit-agent-review-2026-12-20-1.json),
[grader A](answer-acceptance-v10-agent-grades-a-agent-review-2026-12-20-1.json),
[grader B](answer-acceptance-v10-agent-grades-b-agent-review-2026-12-20-1.json) and
[combined grades](answer-acceptance-v10-grades-agent-review-2026-12-20-1.json).

Both graders' full sheets are saved as they returned them. The lock and run also left
one-time records ([lock](answer-acceptance-v10-freeze-reservation-2026-12-20.json),
[run](answer-acceptance-v10-capture-reservation-2026-12-20.json)).

## Next

The app wasn't changed in this task. If these results lead to a fix, v10's questions
become known test cases, and measuring the fixed app needs a new set.
