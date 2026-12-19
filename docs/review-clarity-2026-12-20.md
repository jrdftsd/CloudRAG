# Review clarity fixes: 2026-12-20

Fixes problems 1 to 4 from the [agent walkthrough](agent-walkthrough-2026-12-20.md). The rules, statuses, rule versions, request and report formats, and source documents are unchanged.

## What changed

1. **Results come into view.** After a review, the page scrolls to the result and moves keyboard focus to its heading. Errors work the same way.
2. **Plainer verdicts.**

   | Status | Old heading | New heading |
   | --- | --- | --- |
   | `restriction_detected` | This change matches the documented versioning restriction. | Don't make this change: the documentation says it will fail. |
   | Public-access `requirement_conflict` | The proposed flags conflict with your project requirement. | This proposal doesn't meet your project requirement. |
   | `requirement_gap` | The supplied proposal does not establish old-version expiration. | This proposal has no rule to expire old versions. |

   The `requirement_gap` label changed from "Requirement not established" to "Requirement not met". All other headings are the same, and every result keeps its explanation and scope notes.
3. **Clearer retention form.** It explains "noncurrent". Fields that don't apply look locked, and the form says why. When the block is absent, its two settings show "Not applicable" instead of "unknown".
4. **The failing public-access flag stands out.** Its "Conflicts with requirement" label is colored, and a note says the protection is off but that alone doesn't mean the bucket is public.

## Limits that still apply

- A negative verdict covers only the values entered. The app doesn't inspect AWS, Terraform files or other lifecycle rules.
- A matching result is still not deployment approval.
- The three original review documents keep the earlier wording because old evaluation records depend on their exact contents.
- No person has tested these changes. Human testers are still zero.

Not changed: how evidence is displayed, pale help text and sidebar wording (problems 5 and 6).
