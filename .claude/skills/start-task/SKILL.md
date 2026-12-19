---
name: start-task
description: Start a CloudRAG task before any code is written. Use when beginning a small fix, feature, bug fix, answer or retrieval change, security or setup change, evaluation, refactor, UI polish, docs change or spike, or when the user types /start-task.
---

# start-task

The lanes, start and finish steps, skill overrides and subagent rules live in
[`docs/development-skill-flow.md`](../../../docs/development-skill-flow.md).
Read it in full before step 1 and follow it throughout. If it disagrees with a
skill it names, the guide wins.

## 1. Ask

Read the code and the docs that `AGENTS.md` names for the area. Then ask 3 to 5
numbered questions in one message, each with your recommended answer. Say that
"You pick" accepts the recommendation. Cover only what the request and the
project leave open, such as:

- the outcome, and how the user will know it is done
- what is out of scope
- whether it changes answers, the OpenAI key, server access, Docker or CI
- whether a paid live question is allowed

If the task meets every Small fix condition in the guide, skip the questions.

Done when every question has an answer or none is needed.

## 2. Propose

Show:

- the lane and the branch name
- the lane's skills and the finish steps, in order, as one numbered list
- each optional skill that applies, with its reason
- any skill missing from this session, marked "by hand"

Wait for the user's yes. Change nothing before it.

## 3. Create the branch

Follow the guide's Start section. Done when the new branch is checked out from
current `main`.

## 4. Run the lane

Run each skill in the confirmed order, in this session. Name the step first, for
example "Step 2 of 7: writing-plans". If the plan changes, show the new list.

Done when every confirmed lane step has run or the user has dropped it.

## 5. Finish

Run the guide's finish steps. Small fixes and spikes skip them. Show the changed files, what you
checked and what you didn't, then ask before pushing or opening a pull request.

Done when the pull request is open, or the user decides not to open one. The
owner merges.
