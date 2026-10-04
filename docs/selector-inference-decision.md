# Source-selector inference decision

2026-10-01, Day 2, Milestone 2. Retested the installed smaller models against the
current source-selection protocol, not the historical free-paraphrase protocol.
**Neither smaller candidate is promoted. This experiment retained pinned Qwen 7B.**
The subsequent 2026-10-03 hosted activation is recorded below; these original
observations and the local profile bytes remain preserved.

## Scope and controlled checks

The machine has a Ryzen 5 5500GT (six cores/twelve logical processors), about
31.4 GiB system memory and integrated Radeon graphics. Ollama 0.35.0 reports
`size_vram: 0` for the measured models. Its runner log reports six generation
threads. These are observations of this installation, not a blanket assertion
about all integrated-GPU acceleration options.

Both candidates use the existing installed digest, prompt 3.0.0, protocol 1.1,
4,096-token context, 800-output-token budget, temperature zero and seed 42.
All 151,665 tokenizer vocabulary IDs were rechecked against each model, and every
completed inference must match local/runtime prompt-token counts. Retrieval,
embedding, corpus bytes, schemas and evidence labels are unchanged.

For every distinct question the script unloads only the selected generation model,
verifies its absence from `/api/ps`, and runs the complete service. Loading is
included in total latency. Exact application-cache hits are rejected for first
requests; selected repeats are measured separately. Other resident models and
system load are uncontrolled. This removes generation-prefix reuse for the measured
first requests but is not a controlled multi-machine or hardware comparison.

Seven existing critical development cases cover KMS meanings/nesting, ACL
negations, noncurrent retention roles, unknown deployed state, misleading quoted
instructions, current/noncurrent age comparison and public-policy restrictions.
The case files and criteria remain unchanged and their hashes are saved with
each report. These are regressions, not a new independent acceptance set.

## Results and decision

| Candidate | Cold-model request range | Full passes | Partial | Failures | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| Qwen 1.5B | 10.8–12.9 s | 4 | 1 | 2 | Reject: false abstentions and missing nesting |
| Qwen 3B | 21.0–25.5 s | 5 | 1 | 1 | Reject: answers an unknown-state request and misses nesting |

The [1.5B observations](selector-speed-15b-critical-cold.json) preserve a Q01
answer with both field meanings but no outer `rule`/inner-block nesting example.
Q12 and N05 falsely abstain despite available evidence. Q04 preserves the requested
facts but adds unrelated background. Its expected-status agreement is 5/7;
that does not establish completeness.

The [3B observations](selector-speed-3b-critical-cold.json) also omit Q01's nesting.
Q09 returns an encryption example and unrelated configuration definitions instead
of abstaining about unknown live bucket access and key usability. The response
does not explicitly assert a live-state value, but it still violates the request's
required abstention and gives an irrelevant answer. Other six statuses agree with
expectations; only five meet the full factual criteria because Q01 is partial.

Both candidates retain exact source quotes, showing why provenance cannot replace
relevance, completeness or abstention review. The implementing agent source-grades
these cases; independent human review and participant testing remain pending.
Preserved [manual grades](selector-speed-grades.json) include those limits.

The [retained 7B verification](selector-speed-7b-default-cold-verification.json)
uses the same cold-model method for Q01 and Q09. It includes the complete original
KMS nesting example and correctly abstains about unknown deployed state. Those
two requests took 42.85 and 47.25 seconds. The default profile's byte hash matches
its pre-experiment copy. These two observations verify retention of the required
behavior, not broad final accuracy or a representative latency percentile.

Neither candidate reaches the ten-second cold-model target here. Their lower
latency cannot justify replacing the default with a model that regresses required
behavior. Historical 7B warm sequential checks took 28.5–41.9 seconds; those
different conditions are not used to claim a controlled percentage speedup.

## Reproducibility and safe experiment support

`createAnswerService` accepts a trusted internal `generationConfigPath` option
for CLI experiments. Its default remains `config/generation.local.json`.
HTTP requests still accept only a question and cannot supply a profile/path.
Candidate profiles are saved as `config/generation.selector-1.5b.json` and
`config/generation.selector-3b.json`; they are rejected experimental profiles,
not recommended app defaults. Normal model/tokenizer and cache-identity checks
apply to every profile. No UI or answer contract has changed in this step.

```powershell
# Use a new label; existing observations cannot be overwritten.
node backend/scripts/benchmarkSelectors.js 1.5b another-15b-run Q01-kms-nesting Q09-unknown-live-state
node backend/scripts/benchmarkSelectors.js 3b another-3b-run Q01-kms-nesting Q09-unknown-live-state
node backend/scripts/benchmarkSelectors.js 7b another-default-run Q01-kms-nesting Q09-unknown-live-state
```

An exit success means observations were captured. Source grading must be performed
separately; status agreement, JSON validity, token parity and exact quotes do not
constitute semantic acceptance. Raw complete sources live under ignored
`evaluation/results/`; public reports preserve answers, mappings and timing.

Validation, **90 tests**, and production build pass after the isolated experiment
support was added. No default model change, hosted API, new model download,
infrastructure operation, commit or push is performed. Milestone 2 remains ongoing.

## Next inference choice

| Path | What is needed | Tradeoff and next concrete check |
| --- | --- | --- |
| Hosted inference | Provider choice, access/credential setup and usage budget | Adds network dependence and sends the selected public corpus/question to the provider. Implement a pinned provider profile, verify the source-selection contract, and compare fresh-request speed/quality before promotion. |
| GPU-capable local machine | Access to another machine and supported acceleration | Retains local processing. Verify actual model offload and rerun identical quality/timing checks; hardware alone is not an accuracy guarantee. |
| Current CPU installation | No new service or hardware | Keep 7B general questions with visible latency and use the three existing deterministic review tools for fast bounded tasks. Do not advertise a ten-second general-answer promise. |

Choose the available inference path before implementing an external provider or
planning hardware expenditure. Independent quality acceptance still follows
any successful performance experiment.

The subsequent user-authorized follow-up selects OpenAI for an isolated hosted
experiment and creates a key securely. The first exhausted-credit preflight is
preserved. A user-supplied replacement credential subsequently passes generation
on 2026-10-03. Hosted prompt 3.1.0 records 23 full passes, one retained MFA-detail
partial, and a 2.34s median across 20 model-backed requests. All seven critical
cases pass. These are sequential development observations, not independent
acceptance. No provider promotion occurred in the credential-verification task.
The next user-authorized task activates that tested hosted profile in the app:
npm start selects OpenAI; npm run start:local selects the unchanged local 7B
profile. See [hosted inference](hosted-inference.md) and
[activation checks](hosted-app-activation-2026-10-03.md). Independent acceptance
remains pending; the original candidate failures and source grades are preserved.

Ollama's [generate API](https://docs.ollama.com/api/generate) defines separate load,
prompt-evaluation and output-evaluation timings and supports model unload via
`keep_alive: 0`. Its [FAQ](https://docs.ollama.com/faq) documents inspecting actual
CPU/GPU placement with `ollama ps`. These references explain the measurement
method; the numerical results above come from this project's local observations.
