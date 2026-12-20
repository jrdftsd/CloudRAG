# Answer-quality evaluation v11

Prepared on 2026-12-20. The questions are committed before the app sees any of them.
No answer exists yet, and no person has reviewed this set.

v11 measures the app after [the wrongly refused questions were fixed](wrongly-refused-questions-correction-2026-12-20.md).

## Questions

[The set](../evaluation/answer-acceptance-v11.json) has 24 questions in two groups
that are scored separately, as in v10.

- **L01 to L18, everyday.** Short, natural questions. The app should answer 13 and
  decline 5, because the sections it uses don't cover those.
- **M01 to M06, hard.** Longer requests with several parts or exclusions. The app
  should answer 4 and decline 2.

A separate read-only agent wrote every question and criterion, plus 20 ordered
reserves. It worked from one file holding the 15 registered sections. It wasn't told
how the app works or where it has failed, and it reported that it saw no project
instructions, earlier sets or past results.

The session that maintains the app didn't choose or reword any question. It could
only replace one that repeats an earlier question or is factually wrong, using the
next reserve of the same kind. "The app may refuse this" wasn't a reason to replace
one, and no question was checked against the app's request rules.

### Replaced questions

A question counts as a repeat when every fact it asks for is already required by one
v10 question, or is the answer to one of the five new questions (N1 to N5) tried
while the app was being fixed. Nine of the writer's 24 were repeats. None was
factually wrong.

| Writer's question | Repeats |
| --- | --- |
| 2, cost of overwriting a file nightly | J05 |
| 4, KMS without a key ID | J09 |
| 5, keeping the public access block on destroy | K04, N2 |
| 8, setting versioning back to Disabled | J04 |
| 9, clearing leftover delete markers | K02 |
| 12, permanent deletes after enabling versioning | J06 |
| 13, all four public access settings | J10 |
| 14, whether versioning is on for a named bucket | J16 |
| 19, encryption example and `sse_algorithm` | K01 |

Five reserves were skipped for the same reason: 1 (J02), 6 (J01), 7 (J11), 11 (J15)
and 12 (J14). Reserves 2, 3, 4, 5, 8, 9, 10, 13 and 15 took the nine places.

The check covers meaning only against v10 and N1 to N5, the questions behind the
latest fix. Against older sets it covers exact wording, so some facts appear there too.

Removing repeats narrowed the set. The writer's 24 used all 15 sections; the final 17
answerable questions use 9. No question asks about a live bucket any more, and none
needs the encryption sections. v11 says nothing new about those.

### Corrected criteria

The writer first listed unwanted but true text as forbidden in five chosen questions
(L10, M01, M02, M03 and M04). A forbidden item counts as a false or misleading
statement, so the maintaining session asked the writer to move those exclusions into
the required items. Breaking one still costs the full pass.

The source check then led to four rewordings: L03-R1, M05-F1, M06-R1 and M06-F1. It also
suggested narrowing the forbidden items in L14, L15, L16 and L18 to false statements
only. Those stay as written, because v10 also counted an off-topic passage offered as the
answer, and dropping that would loosen the pass mark. The rule is now stated under
Grading. No question changed.

## Pass mark

The pass mark is the same as v10's. v11 passes only if both are true:

1. At least 16 of the 18 everyday questions are full passes.
2. No answer in either group contains a false or misleading statement.

The hard group gets a score but has no pass mark of its own.

v10 scored 13 of 18 and 5 of 6. The format and pass mark match, but the questions
differ and each set runs once, so a higher score suggests an improvement without
proving one.

## Grading

Two separate read-only agents grade the same saved answers. Neither wrote the
questions, and neither sees the other's grades. Each one fills in a copy of
[the blank sheet](../evaluation/answer-acceptance-v11-review-template.json).

- `required`: `met` or `unmet`. `forbidden`: `absent` or `present`.
- `claimSupport`: `supported`, `unsupported` or `not_applicable`. Use `unsupported`
  when the answer says something its source doesn't, or uses a real quote in a way
  that misleads the person asking.
- `grade`: `full_pass`, `partial` or `failure`. A full pass needs every required item
  met, every forbidden item absent and no unsupported statement.

The app answers with quoted passages. A required fact is met when those passages
state it clearly enough for the person asking to act on it. Extra relevant text is
fine unless the question rules it out. Where a criterion asks for a complete
definition, example, note or warning, all of it must be there.

Judge every answer against the 15 registered sections of the pinned documents, because
those are all the app can use. Other parts of a file may contain more.

When the app should decline, a pass means it declines without offering other text as
the answer. A list of the sources it searched doesn't count as an answer. Offering any
quoted passage as the answer to one of these questions misleads the person asking, even if
the quote is accurate: mark `claimSupport` as `unsupported`. The one exception is a passage
quoted for part of the request with a clear note that the rest isn't covered. That isn't a
pass, but it isn't misleading either. Declining a question it should answer is a failure, but it isn't a false statement. The reason after
"Declines:" in a criterion is for graders; a plain decline is enough.

An `unsupported` mark or a `present` forbidden item counts as a false or misleading
statement, and one from either grader is enough. A question counts as a full pass only if
both graders give it one. Nobody settles disagreements afterwards; the report lists them.

## Fairness rules

- Another read-only agent checks every criterion against the pinned sources before
  the lock. Its first pass confirmed every required fact in the answerable questions and
  raised wording problems in L03, L14, L15, L16, L18, M05 and M06. Its second pass
  confirmed all 24 and suggested two clearer grading sentences, which were added.
- The lock records the exact contents of the app, settings, sources, old evaluations
  and this set, including the first check's rule version, which v10's lock didn't
  name. It is made once and never refreshed.
- The app receives only the question. Expected answers never reach it.
- All 24 questions run once, in order. The first error stops the run. Questions not
  asked count as not passed, and nothing is retried.
- Every answer, failure and disagreement is kept. Any fix is a separate later task
  and needs a new set.
