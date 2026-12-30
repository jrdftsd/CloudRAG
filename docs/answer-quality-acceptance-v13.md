# Answer-quality evaluation v13

Prepared on 2026-12-31. The questions are committed before the app sees any of them.
No answer exists yet, and no person has reviewed this set.

v13 measures the app after two changes:
[the misleading answer fixes](misleading-answers-correction-2026-12-24.md) and
[the failed uploads fix](failed-uploads-correction-2026-12-24.md).
It is the first evaluation of an app that checks its own answer with a second OpenAI request.

## Questions

[The set](../evaluation/answer-acceptance-v13.json) has 24 questions in two groups
that are scored separately, as in v10 to v12.

- **W01 to W18, everyday.** Short, natural questions. The app should answer 13 and
  decline 5: two about other products (W14, W15) and three about S3 or Terraform
  topics that the sections don't cover (W16, W17, W18).
- **Y01 to Y06, hard.** Longer requests with several parts or exclusions. The app
  should answer 4 and decline 2.

Every one of the 16 registered sections is needed by at least one question. In v12, 5 of 15 weren't.

**None of these are real user questions.** The owner had none to share. A separate
read-only agent wrote every question and the first version of every criterion. It read two files:
the 16 sections, and a plain list of 243 earlier questions in alphabetical order with no results.
It reports that it saw no project instructions or earlier results. It could see the owner's
messages asking for v13.

The session that maintains the app didn't reword any question. After the source check it reworded
three criteria and turned two forbidden items into required ones (see [Fairness rules](#fairness-rules)).
It applied the replacement rules below, which were set before any question was written. "The app may
refuse this" wasn't a reason to replace one, and no question was run through the app or its request
rules. The only lookup was whether the products named in W14 and W15 are on the app's lists.

### Reused facts

The documents are small, and earlier sets used most of their common facts. In v12 that pushed the
questions towards rare facts. For v13 the owner agreed that a fact may be used again if the question
describes a new situation and isn't a reworded old question.

Reuse can make a set easier, because the app may have been fixed on that very fact. So each question
is labelled, and the report gives a score for each label:

| Label | Meaning | Should answer | Should decline |
| --- | --- | --- | --- |
| `new` | No earlier question needed this fact | 1 | 6 |
| `used` | An earlier question needed the same fact or the same sentence | 12 | 1 |
| `corrected` | The app was changed after getting this fact wrong | 4 | 0 |

For a question to decline, "the same fact" means the same product or the same missing topic. The labels cover v10
to v12 and the questions used while changing the app since then. Older sets were only checked for
matching wording and repeated questions, so a `new` fact may appear there. The
[set](../evaluation/answer-acceptance-v13.json) lists the earlier questions for each case.
Graders don't get the labels.

**Only one question the app should answer uses a `new` fact (W02).** v13 mostly tests whether the app
handles known facts in new situations. It says little about facts nobody has asked about. Even W02
is close to an earlier question about the bucket name prefix, which has the same "Forces new
resource" note.

### Replaced questions

A question was replaced if it did one of these:

- **Reworded an earlier one:** the same fact in the same situation, or matching wording.
- **Was factually wrong**, or should have had the other outcome. None did.
- **Named a listed product**, for the two questions about other products.
- **Needed the same fact as another question in this set.** None did.

The replacement was the next reserve of the same kind that uses a section no kept
question uses. If there was none, it was the next reserve of that kind.

| Kind | Writer's originals kept | Replaced |
| --- | --- | --- |
| Everyday, answerable | 11 of 13 | 2 repeats: an example of a bucket with tags (now W01), and whether a file deleted from a versioned bucket is still there (now W11). |
| Everyday, other products | 1 of 2 | 1 on a list: Azure. W14 took its place. |
| Everyday, not covered | 3 of 3 | 0 |
| Hard, answerable | 4 of 4 | 0 |
| Hard, not covered | 2 of 2 | 0 |

The first version of this set kept the deleted file question, because it also asked what a delete
marker is. The source checker pointed out that an earlier question needs all the same facts, so it
was replaced before the lock.

These kept questions were close calls:

- **W04** asks about going from `Suspended` to `Disabled`. v10's J04 asked about `Enabled` to `Disabled`.
  It stays because it starts from a different state and tests a different misunderstanding.
- **W05** uses the same sentence as "can the number of days before deletion be zero". Wanting a
  lifetime of 12 hours is a new situation.
- **W07** uses the same example as v12's Q01, which asked what has to be in place first. Asking how to
  force the order is new.
- **W11**, the replacement, uses the same sentence as "is versioning already switched on when I make
  a brand new bucket?". Asking whether an existing bucket kept an overwritten file is a new situation.
- **Y02** starts with the question v10's J06 asked, then adds three more. It stays because no single
  earlier question asks for all of it. The same rule was used for v12's longer questions.

## Pass mark

The pass mark is the same as v12's. v13 passes only if both are true:

1. At least 16 of the 18 everyday questions are full passes.
2. No answer in either group contains a false or misleading statement.

The hard group gets a score but has no pass mark of its own. Neither do the labels.

v12 scored 16 of 18 and 6 of 6, with two misleading answers. The format and pass mark match, but
the questions differ and each set runs once, so a higher score suggests an improvement
without proving one. v13 also reuses more facts than v12, so the two scores aren't directly comparable.

## Grading

Two separate read-only agents grade the same saved answers. Neither wrote the
questions, and neither sees the other's grades. Each one fills in a copy of
[the blank sheet](../evaluation/answer-acceptance-v13-review-template.json).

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

Judge every answer against the 16 registered sections of the pinned documents, because
those are all the app can use. Other parts of a file may contain more.

When the app should decline, a pass means it declines without offering other text as
the answer. A list of the sources it searched doesn't count as an answer. Offering any
quoted passage as the answer to one of these questions misleads the person asking, even if
the quote is accurate: mark `claimSupport` as `unsupported`. The one exception is a passage
quoted for part of the request with a clear note that the rest isn't covered. That isn't a
pass, but it isn't misleading either. Mark its required item `unmet`, its forbidden items `absent`,
the grade `partial`, and `claimSupport` as `supported` if the quote is accurate.

Declining a question it should answer is a failure, but it isn't a false statement. The reason after
"Declines:" in a criterion is for graders; a plain decline is enough. For a plain decline, mark
`claimSupport` as `not_applicable`.

A criterion that starts with "Yes", "No" or "It is expected" is met when the quoted passage makes
that answer clear. The word itself isn't needed, but the rest of the criterion still has to be met.

An `unsupported` mark or a `present` forbidden item counts as a false or misleading
statement, and one from either grader is enough. A question counts as a full pass only if
both graders give it one. Nobody settles disagreements afterwards; the report lists them.

Six questions need a note, because of how the sections are written:

- **W05.** The full `days` entry is enough. It says the value is in days and must be a non-zero
  positive integer.
- **W06.** The full `days_after_initiation` entry is enough. The setting's name says where the count
  starts, and the entry says an incomplete upload is aborted after that many days.
- **W11.** The paragraph about recovering files from versioning-enabled buckets may be quoted as well.
  It doesn't count as W11-F1 or W11-F2, because it says which buckets it is about.
- **Y01.** The rule is part of one long code example that also has a rule for old versions. The app
  can't cut code, so quoting the whole example is fine, even though the question rules out old versions.
  The example's `tmp/` and `config/` rules don't count as Y01-F1 or Y01-F2. Presenting either of
  them as the answer does count as misleading.
- **Y03.** The first bullet of AWS's public access advice ends with advice about Organizations, so
  quoting that bullet means Y03-R4 is `unmet`. The sentence before the list doesn't mention them.
- **Y04.** The full `acl` and `grant` entries are enough. The sections give no allowed values or
  default for `grant`.

If a question ends in an error, there is no answer to grade. Mark every required item `unmet`,
every forbidden item `absent`, `claimSupport` as `not_applicable` and `grade` as `failure`.
It counts as not passed, but not as a misleading statement.

`requiredEvidence` lists where the answer was found. It isn't graded: the same fact quoted from
another registered section counts. If the app quotes a passage for part of a request it should
decline, with a clear note that the rest isn't covered, the forbidden item is `absent`.

## Fairness rules

- Another read-only agent checked every criterion against the pinned sources before the lock.
  It agreed with every expected outcome and with 88 of the first 89 criteria. Its report led to one
  replaced question (W11), one narrower criterion (Y01-F2), two more accurate decline reasons
  (Y05, Y06) and clearer grading notes.
- Separately, the session that maintains the app changed Y03 and Y04. Leaving out what the question
  excludes is now a required item instead of a forbidden one. The checker hadn't suggested this.
  Including it is a miss, not a false statement, and v11 and v12 graded it that way. It also means
  such a miss can't fail the whole set.
- The checker then confirmed every changed question and criterion. Its second report led to a few
  more wording fixes in this document and in the set's limitations text, which weren't checked
  again. No question or criterion changed after that.
- The lock records the exact contents of the app, settings, sources, old evaluations
  and this set, plus the version of every request rule. That now includes the answer
  check, which is new since v12. It is made once and never refreshed.
- The app receives only the question. Expected answers never reach it.
- Search uses the real Qdrant database in Docker.
- All 24 questions run once, in order, and nothing is retried. Each one takes up to two OpenAI requests:
  one to choose passages and one to check them.
- An error that affects one question, such as a timeout, counts as not passed and the run continues.
  This is new in v13; in v12 the first error stopped the run. A billing, key, model or
  setup error still stops it. So does any error after which the app or its search doesn't
  become ready again. Questions not asked count as not passed.
- If the run stops before the last question, v13 doesn't pass, whatever the score.
- Every answer, failure and disagreement is kept. Any fix is a separate later task
  and needs a new set.
