# Development skill flow

Which Claude Code skills to run on each branch, from creating the branch to the
merged pull request.

For the visual version, open [`development-skill-flow.html`](development-skill-flow.html)
in a browser. If you change a lane, change both files.

Project rules in [`AGENTS.md`](../AGENTS.md) come first, then this guide, then a
skill's own instructions.

## How to use it

Type `/start-task` and one sentence about the task. The skill asks a few
questions, proposes a lane from this guide, and runs it once you confirm.

To run one skill on its own, type its command and what you want:

```text
/superpowers:systematic-debugging the retention review shows the wrong count
```

## Start: every branch

```powershell
git switch main
git pull
git switch -c feat/name
```

- Use `feat/`, `fix/`, `docs/` or `chore/`. Spikes use a local `spike/` branch.
- Never commit to `main`.
- If the checkout has uncommitted work or is in use on another branch, create a
  separate worktree from `origin/main` instead.
- Frozen files need exact line endings, so check both settings before switching
  branches. They must print `false` and `lf`:

  ```powershell
  git config --local core.autocrlf
  git config --local core.eol
  ```

  For a new clone, set them as it is created, because a later change doesn't
  repair files already checked out:

  ```powershell
  git clone -c core.autocrlf=false -c core.eol=lf https://github.com/jrdftsd/CloudRAG.git
  ```

- If the code is unfamiliar, run `/pstack:how` first.

## Choose a lane

| If the change… | Lane |
|---|---|
| adds something the app can't do yet | [New feature](#new-feature) |
| fixes one file, and the cause is obvious | [Small fix](#small-fix) |
| fixes anything else that is broken or wrong | [Bug](#bug) |
| affects retrieval, prompts, request rules or source documents | [Answer change](#answer-change) |
| affects the OpenAI key, server access, Docker, CI or packages | [Security and setup](#security-and-setup) |
| freezes, captures and grades a new question set | [Evaluation](#evaluation) |
| keeps the behavior and improves the code | [Refactor](#refactor) |
| changes only how a screen looks | [UI polish](#ui-polish) |
| changes only Markdown files | [Docs only](#docs-only) |
| tries an idea you may drop | [Spike](#spike) |

If two lanes fit, use the riskier one: Answer change or Security and setup. For
example, a bug in a request rule is an Answer change; add
`/superpowers:systematic-debugging` at its start.

Run each lane's skills in order. *Optional* skills run only when their condition
applies.

### Small fix

Use this only when all of these are true:

- the fix changes one file, plus a test if one is useful
- the cause is obvious without investigation
- it doesn't affect answers: retrieval, prompts, request rules, generation or
  source documents
- it isn't in a [risky area](#finish-every-branch-except-small-fixes-and-spikes)
- the file isn't [frozen evidence](#frozen-files-and-recorded-results)

| Stage | Step |
|---|---|
| Build | Make the fix |
| Build | Run `npm run validate`, `npm test` and `npm run build` |
| Build | Read the full diff. Remove anything unrelated |
| Build | Write a short PR description and open the PR after the owner says yes |

It has no skills and skips the finish. CI must still pass, and the owner merges.
If the fix grows or the cause turns out to be unclear, move to the Bug lane.

### New feature

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/superpowers:brainstorming` | Always. Settle what it should do |
| Plan | `/superpowers:writing-plans` | *Optional:* it takes several steps |
| Design | `/mattpocock-skills:codebase-design` | *Optional:* new modules |
| Design | `/mattpocock-skills:domain-modeling` | *Optional:* new terms. Record decisions in `docs/adr/` |
| Build | `/superpowers:executing-plans` | *Optional:* there is a plan |
| Build | `/mattpocock-skills:tdd` | Always for backend logic |
| Build | `/impeccable` | *Optional:* new screens |

### Bug

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/superpowers:systematic-debugging` | Always. Find the cause before changing code |
| Design | `/pstack:why` | *Optional:* the odd code may be deliberate |
| Build | `/pstack:tdd` | Always. Write a failing test, then the fix. If a test is impractical, report the check used instead |

### Answer change

This lane stops at development checks. A new frozen evaluation is a separate
task on its own branch.

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/pstack:why` | Always. Read the past decisions and contracts that `AGENTS.md` names for this area |
| Plan | `/superpowers:brainstorming` | *Optional:* the intended behavior is unclear |
| Plan | `/superpowers:writing-plans` | Always. List what must not change |
| Build | `/superpowers:executing-plans` | Always. One step at a time |
| Build | `/mattpocock-skills:tdd` | Always, inside each step |
| Build | Live question, by hand | *Optional:* it uses the paid OpenAI API. Ask each time |

Also do these when they apply:

| When | Do this |
|---|---|
| The chunker or source documents changed | Run `npm run validate`, `npm test` and `npm run chunks:preview`. The preview is a diagnostic and isn't indexed |
| Source documents changed | Keep the downloaded bytes exactly as they are and update their SHA-256 hashes |
| The index must be rebuilt | Ask first. `npm run ingest` changes the live index. Run one ingestion at a time |
| You want to claim better retrieval | Run `npm run evaluate:retrieval` against real Ollama and Qdrant. It overwrites recorded results |
| A request rule, prompt or protocol changed | Record the new contract in a new file in `docs/` |

Old evaluation questions may be rerun as development checks. Those results
aren't a new evaluation.

### Evaluation

This lane measures the app as it is. Use a `chore/acceptance-vN` branch from
current `main`.

Rules:

- **No app changes.** Only the new question set, evaluation tools and their
  tests, the `acceptance:*` commands in `package.json`, and reports may change.
- **The owner approves the paid capture** after seeing the number of questions.
- **One freeze and one capture.** Never retry, replace a case, tune the
  questions or refresh a lock to improve a score. A stopped run still counts and
  is kept.
- **Keep every result:** partials, failures, errors, stopped runs and reviewer
  disagreements.
- **No fixes here.** A fix gets its own Answer change branch. This set then
  becomes development checks, and the changed app needs a different set.

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/pstack:why` | Always. Read `AGENTS.md`, the latest acceptance rubric and its report |
| Plan | `/superpowers:writing-plans` | Always. Set the scope and pass mark before writing questions |
| Design | Write the set, by hand | Always. Add the questions, rubric and blank ledger, and commit them before any question reaches the app |
| Design | Check the sources, by hand | Always. A separate read-only agent checks every criterion against the pinned documents |
| Build | `/mattpocock-skills:tdd` | Always, for the new version's freeze, capture and audit tools |
| Build | Freeze once, by hand | Always. First run the three checks on a clean commit and in a fresh clone |
| Build | Ask the owner, by hand | Always, before any paid request. First confirm that Ollama, Qdrant and API credit are ready |
| Build | Capture once, by hand | Always. Ask every question in order and save the original responses |
| Build | Grade, by hand | Always. Two read-only agents grade the same capture separately. Neither wrote the questions nor sees the other's grades |
| Build | Report, by hand | Always. Keep answer quality separate from status, citation, routing and timing checks |

The graders return their ledgers and the main session saves them unchanged.
They are agents, so the report must say that human reviewers and participants
are zero.

Each version has its own tools: v9's scripts work only for v9. The last set is
[v9](answer-quality-acceptance-v9.md), and its
[report](answer-acceptance-v9-agent-review-2026-10-19.md) shows the expected
evidence. `npm run acceptance:verify` still selects v9 and correctly fails,
because the app has changed since.

Run the capture from the main project folder. A new worktree has no
`.env.local` or index files. On this branch, add to the end of `AGENTS.md` and
`README.md` without changing earlier text.

### Security and setup

`/security-audit` is required in the finish.

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/superpowers:writing-plans` | *Optional:* it takes several steps |
| Build | `/superpowers:executing-plans` | *Optional:* there is a plan |
| Build | `/mattpocock-skills:tdd` | Required when server code changes, meaning `backend/src/` or `backend/scripts/serve.js` |
| Build | Make the change, by hand | Always. Follow the limits below |

| Area | Limits |
|---|---|
| Key | Only in the ignored `.env.local`, loaded only by the server. Never print it, send it to the frontend or add it to an image |
| Server | Web requests can't choose a provider, profile or file path. Clean errors before returning them. Show the provider notice. Never switch providers silently |
| Docker | Read [`docker-qdrant.md`](docker-qdrant.md) and [`docker-app.md`](docker-app.md). Pin image digests, publish ports on `127.0.0.1` only, and keep `.dockerignore` an allow list |
| CI | Read [`ci.md`](ci.md). Keep it offline and free of secrets, with actions pinned by commit |
| Index | Never run `docker compose down -v`. It deletes the stored index |
| Windows | Never turn off or bypass Smart App Control |

### Refactor

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/pstack:how` | Always. Map how it works today |
| Plan | `/superpowers:writing-plans` | *Optional:* it takes several steps |
| Design | `/mattpocock-skills:codebase-design` | *Optional:* modules change shape |
| Build | `/mattpocock-skills:tdd` | *Optional:* the code has no tests. Cover today's behavior first |
| Build | `/superpowers:executing-plans` | *Optional:* there is a plan |
| Build | `/simplify` | Always. Remove what is left over |

### UI polish

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/impeccable critique` | Always |
| Build | `/impeccable polish` | Always. Fix what the critique found |
| Build | Screenshots, by hand | Always. Before and after, for the PR |

### Docs only

This lane skips the code review in the finish.

| Stage | Skill | When and why |
|---|---|---|
| Build | Edit the docs, by hand | Always. First check that the [file isn't frozen](#frozen-files-and-recorded-results) |
| Build | `/mattpocock-skills:writing-for-agents` | *Optional:* `AGENTS.md` or skills |
| Build | Check commands, by hand | Always. Compare them with `package.json` |

### Spike

A spike has no pull request and skips the finish.

| Stage | Skill | When and why |
|---|---|---|
| Plan | `/mattpocock-skills:research` | *Optional:* read primary sources first |
| Build | `/mattpocock-skills:prototype` | Always. Answer one question |
| Build | Keep it? | If yes, start again in the New feature lane |

## Finish: every branch except small fixes and spikes

| Step | Skill | When |
|---|---|---|
| Verify | `/superpowers:verification-before-completion` | Always. Run the three checks below, then commit |
| Byte check | By hand | *Optional:* frozen or byte-exact files were added. Their staged and fresh-clone copies must match their recorded hashes. See [`checkpoint-publication-2026-10-04.md`](checkpoint-publication-2026-10-04.md) |
| Review | `/code-review medium` | Always, except Docs only. One pass |
| Security | `/security-audit` | *Optional:* a risky area changed. Review only the branch's changes |
| PR text | `/mattpocock-skills:pr` | Always. Use the format below |
| Wording | `/humanizer:humanizer` | Always. Remove AI phrasing. Don't add personality |
| Open | `git push -u origin HEAD`, then `gh pr create` | Always, after the owner says yes |
| Merge | By hand | Check that CI passed. The owner merges with a merge commit. Never squash, because frozen evaluations point to exact commits |
| Feedback | `/superpowers:receiving-code-review` | *Optional:* changes are needed. Return to the lane's Build stage, then verify again |
| Clean up | Delete the branch locally and on GitHub | After the merge |

The three checks are the ones CI runs:

```powershell
npm run validate
npm test
npm run build
```

There is no lint command. CI can't block a merge on this repository, and it
doesn't check live answers. See [`ci.md`](ci.md).

**Risky areas** are the OpenAI key, server access, provider or profile
selection, Docker, CI, packages and deployment.

**PR format:** what changed and why, then **Tested**, then **Not included**. For
a risky change, add **Merge danger**: how hard it is to undo and what it could
break.

**Claims:** passing checks, matching statuses and valid citations don't prove
that answers are correct. Human testing hasn't been done. A review tool that
finds nothing isn't deployment approval.

## Read before changing

| Area | Read first |
|---|---|
| Versioning review | [`versioning-review.md`](versioning-review.md) |
| Public-access review | [`public-access-review.md`](public-access-review.md) |
| Retention review | [`retention-review.md`](retention-review.md) |
| AWS provider versions | [`provider-version-coverage-2026-12-16.md`](provider-version-coverage-2026-12-16.md) |
| Answers and streaming | [`local-rag.md`](local-rag.md), then the newest correction record for the area |
| OpenAI use | [`hosted-inference.md`](hosted-inference.md) |
| Line endings or `.gitattributes` | [`checkpoint-publication-2026-10-04.md`](checkpoint-publication-2026-10-04.md) |

## Where the guide overrides a skill

| Skill | Override |
|---|---|
| `brainstorming`, `writing-plans` | Save specs and plans in `.scratch/plans/`, which Git ignores. Don't commit them. Lasting decisions go in `docs/` |
| `writing-plans` | Always continue with `executing-plans`, never `subagent-driven-development` |
| `executing-plans` | Use the lane's TDD skill in place of `superpowers:test-driven-development`. Stop after the last task: skip its final review and `finishing-a-development-branch` |
| `systematic-debugging` | Use the lane's TDD skill for its test step |
| `research` | The subagent reports back. The main session writes any file |
| `prototype` | Keep the branch local |
| `pr` | Use the PR format above |

## Subagents

One agent writes all the code and tests, in one session. A subagent may only
read and report back. Examples:

- the explorer that `/pstack:how` starts
- a search across many files, or a summary of long output
- two separate causes of one bug, investigated at the same time
- the source check and the two graders in the Evaluation lane

Subagents never edit files, commit, push, open a pull request, or call the paid
API. Add `no subagents` to a request to keep everything in the main session.

## Frozen files and recorded results

Old evaluations are tied to exact file contents. Check a file before editing it:

```powershell
git grep -l "docs/local-rag.md" -- "evaluation/*.lock.json"
```

If that prints a lock file, leave the document as it is and write a new one.
Application code is listed in the locks too and may change; the old verifiers
are then expected to fail. Never refresh a lock to make one pass.

Ten commands replace recorded results that the locks cover. This was confirmed
from the scripts on 2026-12-20:

| Command | Replaces | Also |
|---|---|---|
| `review:verify` | `docs/versioning-review-results.json` | Needs the running app |
| `review:public-access:verify` | `docs/public-access-review-results.json` | Needs the running app |
| `review:retention:verify` | `docs/retention-review-results.json` | Needs the running app |
| `embeddings:verify` | `docs/embedding-verification.json` and `config/embedding.local.json` | Needs Ollama |
| `ingestion:verify` | `docs/ingestion-verification.json` | Adds and removes a test entry in the live index |
| `generation:verify` | `docs/generation-verification.json` | Needs Ollama |
| `chat:verify` | `docs/chat-transport-verification.json` | Paid when the running app uses OpenAI |
| `evaluate:retrieval` | `docs/retrieval-results.json` | Needs Ollama and Qdrant |
| `evaluate:answers` | `docs/answer-smoke-results.json` | Uses the local Qwen model |
| `evaluate:speed` | `docs/speed-quality-results.json` | Uses the local Qwen model |

Run one only when the task needs it. Afterwards, check `git status` and restore
the recorded files unless the new result is meant to be published.

Three scripts without an npm command do the same: `checkAbstentions.js`,
`replaySourceSelections.js` and `reviewRetrievalGap.js`.

These don't replace recorded results:

- `validate`, `test`, `search`, `answer` and `acceptance:verify` save no results.
- `evaluate:quality` and `acceptance:prepare` refuse to replace an existing run.
- `chunks:preview` and `build` replace only files that Git ignores.
- `ingest` changes the live index and files that Git ignores.

## Any time

| Skill | Use |
|---|---|
| `/pstack:how` | Learn how code works |
| `/pstack:why` | Learn why it was built that way |
| `/mattpocock-skills:grilling` | Have a plan questioned before you build it |

## Skills to skip

| Skill | Reason |
|---|---|
| `superpowers:test-driven-development` | Requires test-first for everything. The lanes use `mattpocock-skills:tdd`, which agrees where to test, and `pstack:tdd`, which is made for bug fixes |
| `mattpocock-skills:diagnosing-bugs` | Same job as `superpowers:systematic-debugging` |
| `mattpocock-skills:code-review`, `superpowers:requesting-code-review` | Same job as `/code-review medium` |
| `superpowers:finishing-a-development-branch` | The finish above covers it |
| `pstack:poteto-mode` | A second workflow that can hand code to subagents. Its startup hook suggests it; use this guide instead |
| `superpowers:subagent-driven-development`, `superpowers:dispatching-parallel-agents`, `pstack:swarm`, `pstack:arena`, `pstack:interrogate`, `pstack:thermos` | Use several agents |
| `/code-review` at max or ultra, a full `security-audit` | Many agents, high cost |
| `/ship`, `/steward` | Watch a pull request for days |
| `pstack:typescript-best-practices` | The project has no TypeScript |
| `frontend-design`, `design-taste-frontend` | For new visual identities and marketing sites. This app is a tool |

## Where the skills come from

The skills are installed per computer, not stored in this repository. Only
`start-task` is.

| Skills | Source |
|---|---|
| `superpowers:*` | Anthropic's plugin directory, from [`obra/superpowers`](https://github.com/obra/superpowers) |
| `pstack:*` | Plugin marketplace [`michael-denyer/pstack-claude`](https://github.com/michael-denyer/pstack-claude) |
| `mattpocock-skills:*` | Plugin marketplace [`mattpocock/skills`](https://github.com/mattpocock/skills) |
| `impeccable`, `security-audit` | User skills in `~/.claude/skills/` |
| `humanizer:humanizer` | Plugin synced from the Claude account |
| `/code-review`, `/simplify` | Built into Claude Code |

If a skill is missing, do its step by hand and say so in the pull request.
