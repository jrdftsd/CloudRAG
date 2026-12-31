# Wrong refusals: correction

With the OpenAI profile, the app declined too many S3 questions that its documents answer: 7 of 20 new
ones in [the last correction](search-misses-correction-2026-12-31.md). It now answers 26 of 30 new ones
right, with no misleading answers.

Pass marks for the answer check were missed on the way: both with its old wording, and one with the new.
The owner saw each result and chose how to continue. The five marks for the changed app were all met.

v13 keeps its result. Every question named here is a known test case now, so it can't show how good the
changed app is.

## Cause

Fourteen known questions were wrongly refused, by three different steps.

| Step | Questions | Why |
| --- | --- | --- |
| Choosing passages | C01 C06 C19 K03 H08 I03 A04 A10 | The model had to give up if any part seemed to be missing. That rule is from 2026-10-04, before the answer check existed |
| Answer check | C05 C08 C16 M01 A13 | Mostly chance: the same question can get a different verdict each time. For C16 the model had picked the wrong passages |
| Product check | C11 | Partly chance: it got through in 2 of 3 later tries |

- [Five of them were sent once more](wrong-refusals-diagnosis-2026-12-31.json) through the unchanged
  app, and four got a right answer.
- [Both checks were then asked again](wrong-refusals-repeat-test-2026-12-31.json) about their saved
  answers. A single try of the answer check refused 5 to 11 of about 129 good answers, and let 1 or 2 of
  23 bad ones through.
- The answer check also saw list items without the line that opens their list. "99.99% availability"
  didn't say that it is about S3 Standard.

## What changed

**Sure or unsure** (`source-selections-1.9.0`, prompt 3.4.0, in
[grounding.js](../backend/src/generation/grounding.js) and
[compact.js](../backend/src/generation/compact.js)). When a part seems to be missing, the model no longer
gives up. It says it is unsure and names the closest passages. New instructions also tell it to prefer
the passage that states the deciding rule or limit.

**Three tries** (`answer-check-1.6.0`, in
[answerCheck.js](../backend/src/generation/answerCheck.js)). Both checks are asked three times at once.

| The model is | Answer check | Product check |
| --- | --- | --- |
| Sure | 2 of 3 have to agree | 2 of 3 |
| Unsure | All 3 have to agree | 2 of 3 |

**This changes an earlier rule.** Before, a question was always declined when the model gave up. Now it
can be answered, but only if all three answer checks approve. A refusal by OpenAI itself is still
declined.

**The answer check's wording.** It now skips background, things the person doesn't want, and things they
didn't ask. A value in an example no longer counts as a limit, a default or an allowed value.

**List items** show the line that opens their list, and cite it. This applies to the local profile too.

## What didn't change

- The model, its reasoning effort, the documents, the index, search and the limits
- The first check, its lists and `scopeReason`
- The wording of the product check
- The local Qwen profile's instructions and reply format. It still has neither check
- A failed or unclear reply from a check is still an error, never an answer
- The three review tools, the server and Docker

## Tests

Each paid run was done once, with its pass marks set first.

**The checks, on saved answers.** The marks were at least 22 of 23 bad answers stopped, and at most 3
good ones refused.

| By majority of three | Bad stopped | Good refused | Met |
| --- | --- | --- | --- |
| Old wording | 21 of 23 | 7 of 128 | **No** |
| [New wording](wrong-refusals-answer-check-trial-2026-12-31.json) | 22 of 23 | 5 of 129 | **No**, too many refused |

The product check accepted 0 of 34 questions about other products and declined 0 of 122 about S3, so it
met both of its marks.

With "all three have to agree", no bad answer passed with either wording. That was seen after the run, so
the rule still needed its own test. The owner approved it, and the new wording, on that basis.

**The app.** [186 known questions](wrong-refusals-known-questions-2026-12-31.json) ran at commit
`e26e185`. [60 new questions](wrong-refusals-new-questions-2026-12-31.json), written by a separate agent
that didn't know how the app works, ran at `dd6bdd6` with the same app code.

| Questions | Result | Pass mark | Met |
| --- | --- | --- | --- |
| 14 known, wrongly refused before | 11 right | At least 11 | Yes |
| 82 known, answered before | 2 lost | At most 3 | Yes |
| 90 known, to decline | 1 answered, not misleading | At most 3, none misleading | Yes |
| 30 new, to answer | 26 right | At least 23, none misleading | Yes |
| 30 new, to decline | 0 answered | At most 2, none misleading | Yes |

- **Still refused:** H08, C11 and C16 of the 14, and NA11, NA14, NA20 and NA30 of the new ones.
- **Lost:** Y02 was declined, and N08 ended in an error.
- **Answered but shouldn't be:** D12 asks whether an upload is copied to all three zones before S3
  reports success. The passage says that three zones are used, but not when.
- The model was unsure about 115 of the 120 questions to decline. The answer check approved one of them
  three times: ND23, which is about another product. The product check stopped it.

[The grades](wrong-refusals-grades-2026-12-31.json) come from agents. One graded the known answers that
were new or had changed, without knowing which version was old. Two graded the new answers separately and
gave the same marks.

All paid steps together used about 2,830 requests and cost about 56 US cents.

## Limits

- **It still declines some questions it could answer.** H08, C16 and NA30 fail for reasons that more tries
  can't fix. The check reads the question differently, or the model picks the wrong passage.
- **Errors are more likely.** An answer now needs seven requests instead of three, and one failed request
  is an error. That happened in 2 of 246 questions. Asking again usually helps.
- **It costs and takes a bit more.** One question costs about 0.17 US cents instead of 0.13. Answers took
  4.0 to 4.6 seconds (median) instead of 3.8. Declining takes about 4.2 seconds instead of 1.9, because
  those questions are now checked too.
- The 14 questions met their mark with none to spare.
- The new check wording was written with the saved answers in view, so its test isn't independent. The 60
  new questions are.
- No person graded the answers, and no real users took part.
- The new questions differ from the 20 in the last correction, so 26 of 30 and 12 of 20 can't be compared
  directly.

**A mistake in the repeat test.** E03 is in the saved answers twice, once with a bad and once with a good
answer. The script used the bad passages for both, so the good one is left out above (128 instead of
129). It doesn't change which marks were missed. The file is saved as it ran, and the later test used the
right passages.

## For the next evaluation

- Lock a different question set. Every question used here is a known test case.
- The lock should record prompt 3.4.0 and the two new rule versions, next to the model, both reasoning
  efforts and the 131,072 limit.
- The audit should expect up to seven model requests per question, the model's `unsure` reply,
  `debug.selectionStatus`, and `needed` and `tries` in the check records. `usage` there is the sum of
  three requests.
- A list item can now have a second citation, for its opening line.
- Test the wording of both checks again before changing it, the model or the reasoning effort.

## Checks

- `npm run validate`, `npm test`, `node --test backend/tests/*.test.js` (449 tests each) and
  `npm run build` pass.
- Twelve tests are new, in `listOpeningLines.test.js`, `majorityChecks.test.js` and
  `unsureSelection.test.js`.
- One question was asked by hand in the real app: W12, about the uptime of S3 Standard. It got its answer,
  with the opening line.
- `npm run acceptance:verify` still correctly fails, because the app changed after v13.
