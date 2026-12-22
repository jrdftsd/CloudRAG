# First check: a second look for unknown wording

The first check is a word list. It refused 16 of 40 new everyday-style questions before any
search, such as "someone deleted a file by mistake, can we get it back". For 14 of the 16,
search would have found the right passage. Now a question the list doesn't recognize gets a
second look based on how well search matches it.

## What changed

`scope-request-1.3.0`, in [scopeRequest.js](../backend/src/generation/scopeRequest.js) and
[service.js](../backend/src/generation/service.js):

- A question that passes the word list works as before, whatever it scores.
- Questions that name another service are refused before any search. For questions the word
  list doesn't recognize, a second list adds services such as EBS, SQS, Secrets Manager and
  BigQuery. Storage class questions it doesn't recognize are refused there too.
- Any other question is searched. It continues only if the best passage scores 0.60 or
  more. Otherwise the user sees the same refusal as before, without source cards.
- A question with a documented setting name, such as `skip_destroy`, skips the second look.

Off-topic questions now need the index. If it isn't ready, they return the usual not-ready
error instead of a refusal.

## What didn't change

The model, prompts, documents, index, chunking, raw top five, fetch rules and limits, and the
command, live-state, provider-version and declined-feature rules. `scopeReason` still gives
the same results, because older audits replay runs with it.

## Offline checks

Questions that reach the model, using the real embedding model and an in-memory search:

| Questions | Before | Now |
| --- | --- | --- |
| 40 answerable, used to choose 0.60 | 24 | 36 |
| 25 off topic, used to choose 0.60 | 1 | 5 |
| 15 S3 topics the documents don't cover, used to choose 0.60 | 0 | 0 |
| 20 answerable, unseen | 0 | 14 |
| 20 off topic or not covered, unseen | 0 | 0 |

**One pass mark was missed.** The marks were set before the unseen questions were run: at
least 15 of 20 answerable reach the model, and at least 14 of 20 others are refused. The
first got 14 and the second got 20. The owner chose to keep 0.60 rather than fit it to this
set. The unseen answerable questions were all written to fail the word list.

None of the 267 saved evaluation questions changed. `npm run validate`, `npm test` (364
tests) and `npm run build` pass.

**The review found a gap, now fixed.** With only the original service list, questions such as
"how do i encrypt an ebs volume with kms" scored 0.63 to 0.72 and would have reached the model
with S3 passages. The second service list and the storage class rule were added for this, after
the paid run below. Every question in that run still takes the same path, so it wasn't repeated.

## Development run

31 questions were sent once to the hosted model on 2026-12-23, at commit `debbcb7`, for about
2.8 US cents. The author wrote the questions and compared each answer with its source, so
this isn't an independent review or a score.
[The full run](first-check-second-look-development-run-2026-12-23.json) is saved unchanged.

| Questions | Result |
| --- | --- |
| 26 answerable | 23 right, 1 partial, 2 declined |
| 5 off topic, including "What encryption does WhatsApp use?" | All declined by the model |

- **F15 is the partial.** It asked for Terraform code that keeps old copies. The answer is the
  deprecated `versioning` argument, which names the right resource but shows no code. Search
  missed the example.
- **H11 and H19 were declined** because search missed their passages.
- F17 adds an unneeded "Configuring MFA delete" line.
- All 35 quotes match the pinned files.

## Limits

- 0.60 belongs to nomic-embed-text v1.5 with this chunking. Measure it again if either changes.
- The margin is thin. Unseen off-topic questions scored up to 0.595, and answerable ones as low
  as 0.533. "What happens to the old file when i overwrite it" is still refused.
- The service lists are short. An unlisted service can still get through, such as "terraform
  example for an iam role" (0.657), and the model then has to decline it.
- Some off-topic technical questions reach the model, which has to decline them. Each costs
  about 0.1 US cents.
- Keyword and hybrid search were also tried. On the 40 questions, hybrid search found 35 of the
  passages and today's search found 34, so search wasn't changed.
- Measuring this app needs a different locked question set.
