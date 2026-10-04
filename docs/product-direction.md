# CloudRAG product direction

Recorded 2026-10-01 following the user's request to continue the proposed focus.
This is a product hypothesis and prototype scope, not a claim that file review
or broad AWS review is already implemented.

## Intended user and job

A junior cloud engineer reviewing an S3 Terraform change before applying it.
The user needs to connect a change in their project to the documentation for
their selected provider and the project's stated requirements.

Product promise: **Explain an S3 Terraform change using the user's configuration,
project requirements, and inspectable documentation for the matching provider.**

The expected deliverable is a short review: affected setting, documented
behavior, relevant requirement, evidence, and any information still needed.
It should help the user finish a review rather than only answer a general question.

## Existing foundation and proposed capabilities

Implemented: eight pinned S3 documents, stable evidence labels, local embeddings
and Qdrant retrieval, versioned Terraform documentation, cited local answers,
source inspection, conservative scope checks, cancellation, and answer caching.

Implemented follow-up: explicit provider version, observed current versioning
state, proposed state, and optional input label; one deterministic restriction
check with verified source inspection. See [versioning-review.md](versioning-review.md).
An implemented follow-up adds four explicit proposed public-access flags
and a selected user-supplied all-four-enabled requirement, with per-flag evidence
and unknown handling. See [public-access-review.md](public-access-review.md).
The third implemented review compares noncurrent age/count settings with an
exact user-supplied age-only threshold and distinguishes current expiration
from noncurrent cleanup. See [retention-review.md](retention-review.md).

Proposed: arbitrary configuration/change input, actual provider-version detection,
free-text or broader project-requirement input, and further supported review rules.
The present corpus supports provider 6.66.0 only. A user-supplied version outside
that corpus must be reported as unsupported until appropriate documentation is
added and evaluated. Do not advertise arbitrary provider-version support.

Existing coding assistants can already use project context and Terraform tools.
The differentiation to test is the focused, repeatable S3 review workflow and
its inspectable report. Citations, private context, and version matching alone
are not proof of a unique product or of answer accuracy.

## First prototype boundary

1. Accept a small, explicit S3 before/after configuration and provider version.
   State whether the previous state is observed or only a proposed configuration.
2. Accept project requirements as separately labeled user-provided data.
3. Identify supported settings and match relevant evidence sections. Keep the
   original Milestone 1 benchmark and raw retrieval results as separate baselines.
4. Report supported findings, missing information, and source/version gaps.
5. Offer an inspectable explanation. Suggested changes require their own checks
   before they are presented as valid configuration.

Begin with versioning state, public-access settings, noncurrent expiration,
and default-encryption fields already represented in the corpus. Design and
test the review input/output before adding arbitrary repository parsing.
Do not imply that configuration text proves actual deployed AWS state.

The review prototype must not run Terraform, call AWS, modify infrastructure,
or automatically apply a suggested change. These operations are outside this
prototype's job. A finding is not a complete security audit or deployment approval.

## Acceptance criteria to measure

- Report identifies the supplied setting and input location accurately.
- Each documentation claim has evidence from the selected provider's corpus.
- User requirements are labeled as requirements, not attributed to AWS.
- Unknown deployed state and missing provider coverage remain visible.
- No material source contradiction in the manually reviewed acceptance cases.
- Completeness, citation provenance, and semantic support are scored separately.
- Target usable first review within 10 seconds on the selected inference setup.
  The first deterministic versioning rule measured a 10.6 ms median and 61.1 ms
  maximum over 36 synthetic local HTTP checks. This does not establish performance
  for the broader workflow. Current fresh local answers
  take about 40–58 seconds; cache hits and reused Ollama prompts are separate metrics.
- Test with at least 30 representative requests before reporting latency p95.
  Deterministic review checks and generated explanations should have separate timings.

## Work order and milestone status

Milestone 1 remains complete with its documented retrieval limitation.
Milestone 2 has a working local answer implementation; it does not yet meet
the intended fresh-answer latency or broad answer-quality acceptance criteria.

The validation kit, versioning prototype, bounded public-access requirement
review and noncurrent-retention threshold review are implemented.
Next, use the kit to test whether the report helps users complete a task.
Complete a broader answer review and make the inference decision before claiming
the app is ready for general users. Hosted inference requires a provider/credential
and budget decision; no hosted service has been configured by this product update.

The [separate twelve-case answer review](answer-quality-review.md) is now captured
and source-graded by the implementing agent: seven full passes, three partial
answers and two initial failures. Provider coverage is fixed in a targeted rerun;
the subsequent [source-selection correction](source-selection-answers.md) addresses
the observed ACL contradiction and incompleteness in development checks. Ten initial model requests measured
40.3 seconds median with uncontrolled warm prompt/model reuse. The current CPU
profile missed both the initial semantic check and the fresh-answer latency target.
General answers now copy complete selected documentation, with bounded coverage
of explicitly named fields; independent final quality acceptance remains pending.
Keep bounded reviews as the demonstration workflow while resolving these gaps;
no independent human or participant validation has been completed.

The existing Milestone 3 packaging/CI and Milestone 4 hosting/deployment remain
deferred. This update does not mark them started or silently add a completed milestone.

## User validation

Use [review-validation-kit.md](review-validation-kit.md) with 3–5 potential users.
Ask them to perform the same class of review using their usual search/AI workflow
and the prototype. Counterbalance task order with equivalent scenarios to reduce
learning effects. Record task completion time, correctness, missed warnings,
source-checking effort, and whether the report changes their decision.

Participants and sessions have not been recruited or conducted. Success is an
observed improvement in the review task, not a claim that users prefer a RAG stack.
The user currently has no participants available and authorized continued
development through realistic synthetic checks. User testing remains pending;
the public-access rule's 162 and retention rule's 42 synthetic live checks do not
substitute for participant feedback. The retention review measured 11.5 ms median
and 60.4 ms maximum locally; this does not improve generated-question latency.

Related evidence: [local implementation](local-rag.md),
[measured answer performance](answer-performance.md), and
[Milestone 1 acceptance](phase-1-review.md).
