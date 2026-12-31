# Other products: correction

[v13](answer-acceptance-v13-agent-review-2026-12-31.md) failed partly because two answers were
misleading and none were allowed. W14 asked about Wasabi and W15 about Cloudflare R2, and both got
Amazon S3 passages. v12's P14, about Nextcloud, was the same kind of mistake. With the OpenAI profile,
the app now declines questions about other products, including products that aren't on any list.

v13 keeps its result of 14 of 18 everyday and 4 of 6 hard questions. Its questions are now known test
cases, so they can't show how good the changed app is.

## Causes

- **The first check let them through.** "versioning", "bucket" and "versions of a file" are on its list
  of S3 topics. Its lists of other products are short on purpose and don't name these three.
- **The prompt for picking passages** never says that the documents cover only Amazon S3.
- **The answer check was unreliable here.** "A different product" was one of four rules behind a single
  verdict. Asked again three times, it approved W14 every time, although its own notes named Wasabi and
  quoted a sentence about Amazon S3. It refused W15 three times, but had approved exactly the same input
  in the v13 run.

## What changed

**A product check** (`answer-check-1.3.0`, in
[answerCheck.js](../backend/src/generation/answerCheck.js)). When the model has chosen passages, a
separate short OpenAI request asks which product the question is about. It sees only the question, so
S3 passages can't sway it. If the reply isn't S3, the app declines:

> This question seems to be about another product. These documents only cover Amazon S3.

- A question that only mentions another product is still answered, such as a backup program that
  writes to an S3 bucket.
- A question that needs facts about S3 and another product, such as a comparison, is declined.
- If the check fails or gives no clear reply, the app shows an error, never an unchecked answer.
- It runs at the same time as the answer check, so it adds almost no waiting. It costs about 0.013 US
  cents for each question that reaches it.
- Only the result (`s3` or `other`) and token counts reach the browser. The product name is the model's
  own text, so it stays on the server.

## What didn't change

- The model, the prompt for picking passages, the documents, the index and search
- The wording of the answer check, and the rule about example code
- The first check, its lists, `scopeReason` and the 0.60 floor
- The local Qwen profile, the three review tools, the screens, the server and Docker

## Choosing the version

Two versions were compared on 34 questions: W14, W15, P14, a DigitalOcean Spaces question from the
last trial (X15), and 30 practice questions written before any run. The wording was adjusted once, on
these questions only.

| Version | Mistakes, first wording | Mistakes, adjusted wording |
| --- | --- | --- |
| A: name the product inside the answer check | 4 | 2 |
| B: a separate request that sees only the question | 7 | 0 |

The rule set beforehand was that fewer mistakes wins, so B was built.

## Trial

B's wording was then fixed and tried once. A separate read-only agent had written 60 new questions
without seeing the fix. The pass marks were set first, and all were met.
[The full trial](other-products-trial-2026-12-31.json) is saved unchanged.

| Pass mark | Result |
| --- | --- |
| Declines W14, W15, P14 and X15 | Declined all four |
| At most 1 of 30 other-product questions gets an S3 answer | 0. The unchanged app answered 5 |
| Wrongly declines at most 1 of 30 S3 questions that name another tool | 0 |
| Wrongly declines at most 2 of 92 good saved answers | 1 (P05) |

- The five were about Storj, Vultr and OVHcloud, and comparisons with ZFS and Egnyte.
- **P05 is now declined, although the app used to answer it correctly.** It asks whether service
  control policies are still needed for Block Public Access, and never says S3.
- The unchanged app answered 28 of the 30 S3 questions. The trial tested only the product check, so
  nobody graded those answers.

## Development run

30 questions went once through the finished app, Docker Qdrant and the hosted model on 2026-12-31, at
commit `144e826`: four known and 26 new. The author wrote them and compared the answers with the
sources, so this isn't an independent review or a score.
[The full run](other-products-development-run-2026-12-31.json) is saved unchanged.

| Questions | Result |
| --- | --- |
| 14 about another product | All declined |
| 12 about S3 that mention another tool | 10 right, 1 wrong answer (E03), 1 declined (E11) |
| 4 plain S3 questions | All right |

- Nine of the 14 reached the new check, and it caught all nine. The answer check alone would have let
  seven of them through.
- **E03 got a wrong answer.** It asked for Terraform that stops a bucket from being public, and got the
  deprecated `acl` setting. Search missed the public access example, and the answer check approved the
  wrong passage. The product check can only decline, so it didn't cause this. It is a separate problem.
- E11 (delete logs after 90 days) was declined because search missed the lifecycle passages.
- Answers that were checked took 4.9 seconds (median) and at most 6.9.

All paid steps together used 466 requests, for about 15 US cents.

## Limits

- The local Qwen profile has no answer check and no product check, so it can still answer questions
  about other products with S3 passages.
- The check is a model's judgment and can be wrong both ways, as P05 shows.
- It runs only after the model has chosen passages. Other-product questions that stop earlier get the
  older messages, which don't mention the product.
- The new questions came from an agent and the author, not from real users.
- The token count on the page covers only the first request.
- Costs are estimates from token counts and the prices in [hosted inference](hosted-inference.md).

## For the next evaluation

- Lock a different question set. v13's questions and the ones used here are known test cases.
- Expect up to three model requests per question. `debug.productCheck` holds the new result, and the
  audit needs to know the new message.
- Test the product check's wording again before changing it or the model.

## Checks

- `npm run validate`, `npm test`, `node --test backend/tests/*.test.js` (426 tests each) and
  `npm run build` pass.
- Seven new tests are in `v13Corrections.test.js`. With the old app code, W14 fails its test.
- `npm run acceptance:verify` now correctly fails, because the app changed after v13.
