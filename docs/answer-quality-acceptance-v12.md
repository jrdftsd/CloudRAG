# Answer-quality evaluation v12

Prepared on 2026-12-23. The questions are committed before the app sees any of them.
No answer exists yet, and no person has reviewed this set.

v12 measures the app after two changes:
[the v11 fixes](v11-wrong-answers-correction-2026-12-23.md) and
[the first check's second look](first-check-second-look-2026-12-23.md).

## Questions

[The set](../evaluation/answer-acceptance-v12.json) has 24 questions in two groups
that are scored separately, as in v10 and v11.

- **P01 to P18, everyday.** Short, natural questions. The app should answer 13 and
  decline 5: two about services that aren't on its lists (P14, P15) and three about
  S3 or Terraform topics that the sections don't cover (P16, P17, P18).
- **Q01 to Q06, hard.** Longer requests with several parts or exclusions. The app
  should answer 4 and decline 2.

**None of these are real user questions.** The owner had none to share. A separate
read-only agent wrote every question and criterion from one file holding the 15
registered sections. It could also see the project instructions, because they load by
themselves. Those describe earlier results and some of the causes. It says it set them aside, but
it wasn't blind to them. v11's writer reported seeing none.

The session that maintains the app didn't reword any question. It only applied the
replacement rules below, which were set before any question was written. "The app may
refuse this" wasn't a reason to replace one, and no question was run through the app or its
request rules. The only lookup was whether the service named in P14 and P15 is on the
app's lists.

### Replaced questions

A question was replaced if it did one of these:

- **Repeated an earlier one.** Every fact it asks for is already required by one v10 or
  v11 question, or is the answer to a question used while the app was being changed.
  That includes the unpublished questions that set the second look's score limit.
- **Asked for a fact that another question in this set already requires.**
- **Named a listed service**, for the two questions about other services.
- **Was factually wrong.** None was.

The replacement was the next reserve of the same kind that uses a section no kept
question uses. If there was none, it was the next reserve of that kind.

| Kind | Writer's originals kept | Replaced |
| --- | --- | --- |
| Everyday, answerable | 0 of 13 | 13 repeats |
| Everyday, other services | 1 of 2 | 1 on a list (ECR) |
| Everyday, not covered | 2 of 3 | 1 repeat (L14) |
| Hard, answerable | 3 of 4 | 1 repeat (L10) |
| Hard, not covered | 1 of 2 | 1 repeat (M05) |

**The documents are small, and most of their common facts have been used.** All 13 of the
everyday answerable questions were repeats, and so were 21 of the 24 reserves. The same writer
then wrote 24 more everyday questions and 4 more hard ones, this time with a list of used
facts. That list didn't say how the app had done on them. P01 to P03 come from the first
reserves, P04 to P13 from the second batch.

This has two effects:

- The set leans towards less common facts, so it may be harder or easier than real use.
- The 17 answerable questions use 10 of the 15 sections. None needs the encryption
  sections, the basic bucket example, the public access example or the versioning recovery text.

The repeat check covers meaning against v10, v11 and the questions used while changing the
app. Against older sets it covers exact wording, so some facts appear there too.

## Pass mark

The pass mark is the same as v11's. v12 passes only if both are true:

1. At least 16 of the 18 everyday questions are full passes.
2. No answer in either group contains a false or misleading statement.

The hard group gets a score but has no pass mark of its own.

v11 scored 12 of 18 and 6 of 6, with one misleading answer. The format and pass mark match, but
the questions differ and each set runs once, so a higher score suggests an improvement
without proving one.

## Grading

Two separate read-only agents grade the same saved answers. Neither wrote the
questions, and neither sees the other's grades. Each one fills in a copy of
[the blank sheet](../evaluation/answer-acceptance-v12-review-template.json).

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

P13 doesn't name an argument. The sections repeat the same drift sentence for every deprecated
argument, so a quote from any of them counts.

`requiredEvidence` lists where the answer was found. It isn't graded: the same fact quoted from
another registered section counts. If the app quotes a passage for part of a request it should
decline, with a clear note that the rest isn't covered, the forbidden item is `absent`.

## Fairness rules

- Another read-only agent checked every criterion against the pinned sources before
  the lock. It confirmed all 24 questions and suggested two clearer grading sentences,
  which were added. No question or criterion changed.
- The lock records the exact contents of the app, settings, sources, old evaluations
  and this set, plus the version of every request rule. That now includes the subject
  rule, which is new since v11. It is made once and never refreshed.
- The app receives only the question. Expected answers never reach it.
- Search uses the real Qdrant database in Docker. The checks made while changing the app
  searched in memory.
- All 24 questions run once, in order. The first error stops the run. Questions not
  asked count as not passed, and nothing is retried.
- Every answer, failure and disagreement is kept. Any fix is a separate later task
  and needs a new set.
