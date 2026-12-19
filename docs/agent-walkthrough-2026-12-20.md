# Agent walkthrough of the review tools: 2026-12-20

An AI agent acted as a first-time user and did tasks 1 to 4 from the [tester sheet](user-test-tester-sheet.md). It reached the expected conclusion on all four. The main problems are results that appear off-screen, verdicts that don't plainly say yes or no, and a hard-to-follow retention form.

**This is not human testing. Human testers so far: zero.** The agent already knows S3 and Terraform and reads every word on the screen, so its correct answers don't show that a person would succeed. Its notes on wording and layout are the useful part.

## How it was done

- One agent, one session, using the app in a browser at 1024 × 768. The app ran commit `15fd3fc`.
- It was told to know basic AWS and Terraform and nothing about CloudRAG. It got the four tasks word for word, without the [host guide](user-test-host-guide.md).
- It reported that it had not been given `AGENTS.md`, Git history or saved notes, and that it read no project files. It did see the project folder name, a list of skills and two short messages from the owner.
- The main session then checked its findings in the running app.
- Tasks 5 and 6 were left out because they use paid OpenAI requests. No S3 question was sent.

## Results by task

Ease is the agent's own rating, from 1 (hard) to 5 (easy).

| Task | The app showed | The agent's conclusion | As expected? | Ease |
| --- | --- | --- | --- | --- |
| 1. Versioning, Enabled to Disabled | Documented restriction | "No, I would not go ahead." | Yes | 4 |
| 2. Versioning, state unknown | More information needed | "I can't approve or reject it yet." | Yes | 5 |
| 3. Public access, one flag false | Project requirement conflict | "It breaks our own rule; it doesn't prove the bucket is public." | Yes | 4 |
| 4. Retention, no noncurrent block | Requirement not established | "No. It expires current objects and has no rule for old versions." | Yes | 3 |

It showed none of the warning signs in the host guide. Reading the evidence changed none of its answers.

## Problems, most serious first

### 1. The result appears off-screen

After you submit a review, the page stays where it is and the result opens below the visible area. It can look as if nothing happened.

**Checked:** yes, in all three tools. At 1024 × 768 the whole result was off-screen. At 1440 × 900 it was still fully off-screen for public access and retention, and only the top of the versioning result was visible.

### 2. Verdicts don't plainly say yes or no

- "This change matches the documented versioning restriction." The agent said this "can be skimmed as 'matches, so it's fine'".
- "The supplied proposal does not establish old-version expiration." It said this "sounds like 'we can't tell'", when the practical answer is "no, not as written".

The clear explanation is there, but further down.

**Checked:** the wording is exact. How people read it is the agent's opinion, so a human test should look at this.

### 3. The retention form is hard to follow

- "Noncurrent" isn't explained beside the fields.
- The agent couldn't follow this help text on first read: "Your requirement is an exact noncurrent age threshold without retaining newer versions by count."
- With the block set to "Absent in this proposal", `noncurrent_days` can't be edited but looks almost the same as an editable field.
- The result then shows `noncurrent_days` as "Not supplied / unknown", although the user said the block is absent.

**Checked:** the missing explanation, the help text, the field's appearance and the result label are all as described. How hard the form feels is the agent's opinion.

### 4. The failing public-access flag doesn't stand out

"Conflicts with requirement" has the same colour and style as "Matches requirement", and it is third in a list of four. The text under it describes only what happens "When enabled", not what leaving it `false` means.

**Checked:** yes. The explanation above the list does name the failing flag, which makes this less serious.

### 5. Evidence is hard to read

- Raw markup is visible, such as `~> **Note:**`, code fences, backticks and `<a name="versioning-lifecycle"></a>`.
- Each quote appears twice: once by itself and again inside the longer passage, with no label explaining why.

**Checked:** yes. All six sources repeat their quote and show some raw markup.

### 6. Smaller points

- Help text with important limits is small and pale. **Checked:** it is 11 px with a contrast of about 3.8:1, below the 4.5:1 accessibility guideline (WCAG AA).
- The sidebar shows "Milestone 2", "Your local corpus" and "Review sources verified", which mean little to a new user. Evidence sections also show internal IDs and hashes.
- "Try a requirement conflict" doesn't say what it fills in.

## What worked

- The "What is needed" section made task 2 the clearest result.
- "Supplied by you; this is not an AWS requirement." and the note that a false flag doesn't prove a bucket is public both helped.
- The agent found the evidence in every task. It said it mostly trusted the results because they quote the exact provider version and say what wasn't checked.
- Nothing crashed.

## What the agent wanted added

These are ideas for new features, not defects:

- a suggested next step or corrected Terraform example
- how to look up a bucket's current versioning state
- a way to paste Terraform or plan output instead of retyping it

## Recommended next step

Fix problems 1 to 4 on a separate branch. They affect whether someone sees and understands the result. Problem 5 and the pale text can follow. A plainer verdict must still not sound like deployment approval.

These fixes change only the review tools, not how S3 questions are answered. Finish them before the next answer evaluation, because an evaluation is tied to a fixed version of the app.

## Limits

- One agent and one run. Another run could notice different things.
- It filled in dropdowns with a browser tool, so it didn't test how they feel with a mouse or keyboard.
- It tried no example buttons and opened no external links.
- The layout checks used two window sizes and no phone.
