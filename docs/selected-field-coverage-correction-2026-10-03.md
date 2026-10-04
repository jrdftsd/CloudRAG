# Explicit selected-field coverage correction

On 2026-10-03 the user authorized correcting the v1 A03 omission, regression
verification and a newly frozen acceptance candidate. The
[original v1 report](answer-acceptance-agent-review-2026-10-03.md) remains 17 full
passes and one partial: the raw selector chose the dedicated `status` definition,
but protocol 1.1.0 filtered it out while recognizing `mfa_delete`.

Protocol `source-selections-1.2.0` recognizes a bare Terraform argument name only
through explicit requested field/argument/parameter wording, or a contiguous
requested catalog-name list containing an underscore, backtick or dotted field
reference. Request verbs are explain, describe, define, compare, list, state and
clarify; state/show/tell me whether/what forms also qualify. Ordinary mentions of
bucket, status or days do not activate this additional coverage. Single bare
names without that explicit syntax retain the existing selector behavior.
A complete list boundary is also required: trailing ordinary noun phrases such
as `bucket versioning` or `bucket deletion` must not add a bucket-name definition
or cause an otherwise valid six-block answer to abstain.

The catalog comes from complete Terraform argument bullets in the actual
retrieved context. This adds no facts from absent sections, gold criteria or
model memory. Existing underscore, backtick and dotted recognition remains.
Selected warnings, complete code and referenced field dependencies remain
intact. Preferred non-deprecated definitions retain the existing selection
policy. Abstention is never promoted, complete atoms are not truncated, and
expansion beyond six blocks abstains. Neither the model, hosted prompt 3.1.0,
retrieval configuration nor any pinned source changes.

The protocol participates in the answer cache identity, so the changed behavior
cannot reuse a protocol-1.1.0 cached answer. Trusted startup profile selection,
server-only credential loading and existing grounding/cancellation contracts
remain unchanged.

The regression test reconstructs A03 retrieved chunks from hash-verified pinned
bytes and saved public retrieval identities, then replays its original raw
selector offline. The new result contains all four originally selected complete
atoms, including Required `status` and Enabled/Suspended/Disabled, while the
original saved three-block partial is untouched. This is postprocessor regression
evidence, not new model inference or acceptance. Additional tests cover other
argument families, common-word exclusions, selected dependencies, warnings/code,
dedicated definitions, abstention and the six-block bound.

[V2 preparation and rubric](answer-quality-acceptance-v2.md) define the subsequent
evaluation separately. Human acceptance remains pending and participants are zero.
