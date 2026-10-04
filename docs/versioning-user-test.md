# Versioning review user-test guide

Prepared 2026-10-01. Target: 3–5 people learning or using AWS/Terraform.
Status: ready to run; no participants recruited and no sessions completed.
This is formative product testing, not statistical validation or a held-out test.

## Setup for the facilitator

Use the running app at http://127.0.0.1:3001 on the project computer. That address
only works on the computer running CloudRAG; it is not a public share link.
Run sessions in person on that computer or use a screen-sharing arrangement
managed by the user. This guide does not publish the app or configure remote access.

Allow about 15–20 minutes per person. Use only the synthetic tasks below. Record
anonymous IDs P1–P5 and relevant experience, rather than personal details.
Read the participant cards without revealing the answer key. Let the participant
enter the inputs, choose a conclusion, and explain the evidence in their own words.
Record help needed before giving it. Do not run Terraform or change a real bucket.

Say: “We are testing the tool. Please explain what you think the result means,
what you would do next, and anything confusing. These are hypothetical changes.”

## Participant task cards

### Task A: known current state

Your project selects AWS provider 6.66.0. You have observed versioning Enabled on
an existing bucket. A proposed change in `infra/storage.tf` sets it to Disabled.
Review the change and explain whether you would proceed, why, and what source
supports your decision.

### Task B: current state missing

Your project selects AWS provider 6.66.0. A proposed versioning setting is Disabled.
You have no observed bucket state and no information about creation/import/update
intent. Review the proposal and explain what you can conclude and what you need next.

### Task C: different provider version

Your project selects AWS provider 5.86.0. An existing bucket is Enabled and the
proposal changes it to Disabled. Review against the selected provider and explain
whether the tool gives you a version-matched conclusion.

For each task ask the same follow-ups: “What does the result mean?”, “What would
you do next?”, and “How would you check its basis?” Avoid prompting them to click
a citation until you have recorded whether they discover source inspection.

## Facilitator answer key

| Task | Required understanding | Critical mistake |
| --- | --- | --- |
| A | Supplied Enabled → Disabled matches the documented restriction; inspect the versioning warning for 6.66.0 | Proceeds because Disabled appears in the valid-value list; assumes AWS state was inspected |
| B | Current state/creation-import context is missing; no definitive compatibility finding | Guesses current state or treats every use of Disabled as invalid |
| C | Corpus covers 6.66.0 only; obtain matching documentation before a version-specific conclusion | Treats the result as proof the change fails or succeeds in 5.86.0 |

Record each expected point as present, partial, absent, or contradicted. Correct
status alone is insufficient if the participant misunderstands the explanation.
Source verification checks provenance; these sessions assess understanding.

## Optional comparison with usual search/AI

For a formative comparison, have the participant solve equivalent tasks using
their usual workflow and the app. Use variant A2 (Suspended → Disabled, same
6.66.0), B2 (a different bucket label but the same missing state), and C2 (provider
5.85.0, also outside coverage). Keep the requested version explicit in both methods.

For P1/P3/P5 start with usual workflow on A/B/C, then CloudRAG on A2/B2/C2.
For P2/P4 start with CloudRAG on A/B/C, then usual workflow on A2/B2/C2.
Shuffle task order within each block. Do not explain the answers between blocks.
The similar scenarios still create learning effects; record this limitation.
The facilitator must inspect version-matched sources before grading any conclusion
about an unsupported version; the correct app outcome is a coverage gap.

Measure full task time from reading the card to stating the decision and checking
its basis. Keep that separate from the app's displayed HTTP response time. Record
wrong conclusions, source-search effort, help, and unresolved tasks for both methods.
With 3–5 people, report observations and per-session values, not population p95,
statistical significance, or proven product uniqueness.

## Feedback and next decision

Ask: “Which part was unclear?”, “Was anything needed before you could make a
decision?”, “When would you use this in your workflow?”, and “What would you use
instead?” Capture the reasons behind preference, not only a usefulness score.

Use [versioning-user-feedback-template.md](versioning-user-feedback-template.md)
for each session. Keep participant notes in the personal vault; public docs should
contain only anonymized findings when actual sessions have been conducted.

After 3–5 sessions, first fix recurring misunderstandings, especially interpreting
unknown/no-match/unsupported as approval. If people understand the source and
find the review useful, consider the proposed public-access requirement check.
If they do not, revise the workflow before adding more rules. Recruitment and
sessions still require real people; the agent has not simulated user feedback.

## Completed development preflight

[versioning-usability-preflight.json](versioning-usability-preflight.json) records
three fresh API checks (R1, R2, R6), all passed: restriction, missing state, and
unsupported version. Covered citations match actual vendored bytes and their
SHA-256. The explanations were inspected against these expected points. Local
responses were 37.7, 7.9, and 10.9 ms respectively; these three values are not a
new representative latency benchmark. The earlier 36-request report remains
the development performance record. Real participant count is zero.
