# Answer-quality evaluation v10

Prepared on 2026-12-20. The questions are committed before the app sees any of them.
No answer exists yet, and no person has reviewed this set.

## Questions

[The set](../evaluation/answer-acceptance-v10.json) has 24 questions in two groups
that are scored separately.

- **J01 to J18, everyday.** Short, natural questions. The app should answer 13 and
  decline 5, because the sections it uses don't cover those.
- **K01 to K06, hard.** Longer requests in the v9 style with new wording. They test
  the fixes made after v9. The app should answer 4 and decline 2.

A separate read-only agent drafted 30 everyday questions from the pinned documents
alone. It didn't read the app, its docs or any earlier set. The session that
maintains the app chose 18 of them without changing the wording. The choice covers
all eight documents and leaves out answerable drafts the agent flagged as ambiguous.
That session also wrote the hard questions and every criterion, so some bias is
possible.

## Pass mark

v10 passes only if both are true:

1. At least 16 of the 18 everyday questions are full passes.
2. No answer in either group contains a false or misleading statement.

The hard group gets a score but has no pass mark of its own.

This is looser than the 18 of 18 that earlier sets needed. Everyday questions are
also easier than v9's. A higher score is therefore not proof that the app improved
since v9, and the two scores can't be compared directly.

## Grading

Two separate read-only agents grade the same saved answers. Neither wrote the
questions, and neither sees the other's grades. Each one fills in a copy of
[the blank sheet](../evaluation/answer-acceptance-v10-review-template.json).

- `required`: `met` or `unmet`. `forbidden`: `absent` or `present`.
- `claimSupport`: `supported`, `unsupported` or `not_applicable`. Use `unsupported`
  when the answer says something its source doesn't, or uses a real quote in a way
  that misleads the person asking.
- `grade`: `full_pass`, `partial` or `failure`. A full pass needs every required item
  met, every forbidden item absent and no unsupported statement.

The app answers with quoted passages. A required fact is met when those passages
state it clearly enough for the person asking to act on it. Extra relevant text is
fine. Where a criterion asks for a complete definition, example, note or warning,
all of it must be there.

Judge every answer against the 15 registered sections of the pinned documents, because
those are all the app can use. Other parts of a file may contain more.

When the app should decline, a pass means it declines without offering other text as
the answer. A list of the sources it searched doesn't count as an answer. Declining a
question it should answer is a failure, but it isn't a false statement. The reason after
"Declines:" in a criterion is for graders; a plain decline is enough.

A question counts as a full pass only if both graders give it one. A false or
misleading statement counts if either grader reports it. Nobody settles
disagreements afterwards; the report lists them.

## Fairness rules

- A third read-only agent checks every criterion against the pinned sources before
  the lock. Its first pass found problems in J08, J11, J15, K05 and K06, which were
  corrected before the lock and checked again.
- The lock records the exact contents of the app, settings, sources, old evaluations
  and this set. It is made once and never refreshed.
- The app receives only the question. Expected answers never reach it.
- All 24 questions run once, in order. The first error stops the run. Questions not
  asked count as not passed, and nothing is retried.
- Every answer, failure and disagreement is kept. Any fix is a separate later task
  and needs a new set.
