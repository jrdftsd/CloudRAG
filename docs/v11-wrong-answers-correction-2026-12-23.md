# v11 wrong answers: correction

[v11](answer-acceptance-v11-agent-review-2026-12-20.md) found six questions the app got
wrong, for five different reasons. This change fixes each cause with a small general rule.
v11 keeps its result of 12 of 18 everyday and 6 of 6 hard questions. Its questions are now
known test cases, so they can't show how good the changed app is.

## What changed

**Declining features the documents don't explain** (L17, `subject-request-1.0.0`, in
[subjectRequest.js](../backend/src/generation/subjectRequest.js)). The model quoted a general
lifecycle passage for a question about multipart uploads. The app now declines before the
model when a question is about one of these and no retrieved passage mentions it: multipart
uploads, presigned URLs, event notifications, access points, Storage Lens, Batch Operations,
Inventory or S3 Select. A mention that is only background doesn't count, such as "a bucket
that receives multipart uploads".

**Examples the user ruled out** (L10, `source-selections-1.7.0`). If a question says it
doesn't need lifecycle rules, the model is no longer offered an example containing them. The
example is dropped only when another one covers everything else the question asks for. A
complete example requested by resource name is always kept.

**"From the command line"** (L08, `command-request-1.4.0`). Inside a "when" or "if" clause,
this now says where someone works. It still counts as a request for a command if the question
also asks how to do something, or to be shown or have something done.

**Storage class names** (L06, `scope-request-1.2.0`). The first check now knows names such as
One Zone-IA and Standard-IA when the question is about zones, durability or surviving a
failure. Questions about storage class price or speed are refused, even when they also mention
zones.

**Two AWS guides that search ranks too low** (L05 and L09,
`document-scoped-context-1.4.0`):

- Naming AWS Config, Trusted Advisor, CloudTrail or AWS Organizations also fetches the
  security guide.
- Asking which version a read returns, or how to read an older one, also fetches the data
  protection guide.

## What didn't change

- The model, prompts, documents, index and original top-five ranking
- The limits on extra passages: two documents, three passages each, four in total
- The live-state and provider-version checks
- The three review tools, the screens, the server and Docker

## Limits

- These are word lists and sentence patterns. Other wording can still miss them. For example,
  "Which is safer, Standard-IA or One Zone-IA?" is still refused.
- Features outside the list still depend on the model to notice the gap.
- The pinned Terraform file does describe `abort_incomplete_multipart_upload`, but that
  section isn't indexed. Indexing it would let the app answer L17 and needs an index rebuild,
  so it is a separate task.

## Checks

- `npm run validate`, `npm test` (355 tests) and `npm run build` pass.
- Old and new behavior were compared on all 267 questions in `evaluation/`, using the real
  embedding model, an in-memory search and no paid model. Only seven changed: the six above
  and J14 (presigned URLs), which is now declined without a paid request. None lost a passage
  it needs.
- 26 newly worded questions were tried the same way, and the code was reviewed. Both exposed
  rules that misread some wording. Each was fixed, with a test.
- These checks show what the model is offered, not what it answers.

## Development run

30 questions were sent once to the hosted model on 2026-12-23, at commit `dcd9644`: all 24
from v11 and the six fixed after v10. 25 reached the model, for about 2.3 US cents. The author
compared each answer with its written criteria and source, so this isn't an independent review
or a score. [The full run](v11-wrong-answers-development-run-2026-12-23.json) is saved unchanged.

| Questions | Result |
| --- | --- |
| L05, L06, L08, L09 and L10 | Answered with every required fact |
| L17 | Declined before the model, as it should be |
| The other 18 from v11 | All still right. 17 answers are identical to v11's; L04 is worded differently |
| The six from v10 | All answered correctly and completely |

- L10 gives the right example first, then adds a basic bucket example the question didn't need.
  L09 also adds two general versioning paragraphs.
- All 45 quotes match the pinned files.
- Docker wasn't running, so search ran in memory over the same passages with the same embedding
  model.
- An earlier attempt the same day stopped before any question was sent, because OpenAI rejected
  the API key (HTTP 401). The owner replaced the key.
  [The stopped record](v11-wrong-answers-development-run-stopped-2026-12-23.json) is kept.
