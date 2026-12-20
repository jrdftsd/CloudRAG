# Wrongly refused questions: correction

[v10](answer-acceptance-v10-agent-review-2026-12-20.md) found six questions the app
refused although its sources answer them. This change fixes the three causes. v10 keeps
its result of 13 of 18 everyday and 5 of 6 hard questions. Its questions are now known
test cases, so they can't show how good the changed app is.

## What changed

**The first check** (`scope-request-1.1.0`, in
[scopeRequest.js](../backend/src/generation/scopeRequest.js)). It used to require "S3",
"bucket", "noncurrent" or "object version". It now also accepts:

- versioning, versions of a file or object, lifecycle rules, public access, delete
  markers, server-side encryption and expiring objects
- how storage classes survive failures, but not their price or speed
- moving or removing old versions
- a setting name with an underscore, such as `skip_destroy`, if an indexed Terraform
  section defines it

Questions that name RDS, EKS, Azure, EC2, DynamoDB, CloudFront, Lambda, GCP or Kubernetes
are still refused, even when they also mention S3. This replaces the description of the
check in [local-rag.md](local-rag.md), which is locked.

**Definition lists** (`document-scoped-context-1.3.0`). The answer step understood "Give
the complete definitions of A and B for resource C", but the step that fetches passages
didn't. Both now use the same rule. A named block limits which definition is fetched, and
a request without one clear resource fetches nothing extra.

**Old versions** (also `document-scoped-context-1.3.0`). If a question describes moving or
removing old versions and names no Terraform resource, the app also fetches passages from
`aws_s3_bucket_lifecycle_configuration`. The source card now says "Added from a related
document", because the question may not have named it.

## What didn't change

- The model, prompts, documents, index and original top-five ranking
- The limits on extra passages: two documents, three passages each, four in total
- The command, live-state and provider-version checks, and the answer-selection rules
- The three review tools

A question that fails the first check is refused before the index is opened, unless it
contains a setting name. Then the app verifies the index first and looks the name up.

## Limits

- The first check is a word list. It still refuses S3 questions that use none of its
  words, such as "How do I undo an accidental delete?"
- Some other topics get through, such as "How does git handle versions of a file?" The
  model has to decline those, which uses a paid request.
- Search scores can't replace the list. An off-topic question about WhatsApp encryption
  scored 0.65, higher than J05's 0.61.

- Naming S3 still lets a price question through, and the model may then quote a passage that
  doesn't answer it. This was already true before this change.

## Checks

- `npm run validate`, `npm test` (328 tests) and `npm run build` pass.
- Old and new behavior were compared on all 243 questions in `evaluation/`, using the
  real embedding model and an in-memory search. The first check changed only for J04, J05,
  J07, J08, J09 and J17. J17 is now declined because its command is missing.
- 18 of the 243 get a different set or order of passages. None lost a passage the answer
  must include.

## Development run

20 questions were sent once to the hosted model on 2026-12-20, at commit `4e7757d`, for
about 1.4 US cents. The author compared each answer with its source, so this isn't an
independent review or a score. [The full run](wrongly-refused-questions-development-run-2026-12-20.json)
is saved unchanged.

| Questions | Result |
| --- | --- |
| The six from v10 | All answered correctly and completely |
| J14 to J18, K05 and K06 | All declined, as they should be |
| v9's I02 and I03, whose passages changed | Both still complete |
| Five new ones (N1 to N5) | Four right, one wrong |

**N5 was wrong.** "Which storage class is cheapest for data I rarely read?" got a passage
about durability that says nothing about price. The run's version of the first check
accepted any mention of storage classes. It was then narrowed, so N5 is refused before any
search. A test covers this, and the paid run wasn't repeated.

Docker wouldn't start, so the run searched the same passages in memory with the same
embedding model. Compared with the database's saved top five for 32 older questions, 31
matched exactly. The other was a near-tie. Scores differed by at most 0.00012.
