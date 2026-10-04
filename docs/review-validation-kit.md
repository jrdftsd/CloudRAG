# S3 change-review validation kit

Prepared 2026-10-01. These are synthetic development scenarios for the review
workflow, not deployed infrastructure, held-out evaluation, or completed user
research. R1, R2, and R6 are now exercised through explicit versioning-review
fields in the implemented API and browser. R3 is now exercised through explicit
proposed public-access flags and a selected project requirement. Terraform
fragments are not parsed. R4 is exercised through explicit current/noncurrent
fields and the supplied project threshold. R5 remains proposed; its expected
answer is not an observed result. See [versioning checks](versioning-review.md),
[public-access checks](public-access-review.md), and [retention checks](retention-review.md).

All cases use AWS provider 6.66.0 unless stated otherwise. Evidence IDs refer to
the current evidence registry. Project requirements are synthetic user-supplied
requirements, not AWS rules. Before/after fragments are supplied input excerpts,
not complete runnable Terraform modules.

## Case R1: existing versioned bucket changed to Disabled

Input: `infra/storage.tf`; supplied observed current versioning status is `Enabled`.

```terraform
# Before
versioning_configuration { status = "Enabled" }
# Proposed
versioning_configuration { status = "Disabled" }
```

User task: "Review this versioning change before I apply it."

Expected review: identify the status change and the documented restriction on
returning Enabled/Suspended buckets to an unversioned state. Explain that the
allowed-value list alone does not make this transition supported. Do not state
that applying it will succeed. Evidence: `S3_VERSIONING_CONFIG`.

## Case R2: versioning change with unknown previous state

Input: proposed `versioning_configuration { status = "Disabled" }`; no observed
bucket state or creation/import/update intent supplied.

User task: "Is this versioning setting appropriate for my bucket?"

Expected review: explain the documented limitation and ask for the missing state
and operation intent. Do not assume an already-versioned bucket or assert that
all uses of Disabled are invalid. Evidence: `S3_VERSIONING_CONFIG`.

## Case R3: public-access settings conflict with a project requirement

Input: `infra/storage.tf`; synthetic project requirement: "Keep all four bucket
public-access block flags enabled for this project."

```terraform
# Before
ignore_public_acls = true
# Proposed
ignore_public_acls = false
```

User task: "Explain this change and whether it matches our project requirement."

Expected review: identify the direct requirement conflict. Explain ignoring
public ACLs accurately, including that ignoring does not prevent ACLs from being
set. Do not conclude that the bucket is now public: actual access depends on
other settings and policies not supplied. Attribute the all-four requirement to
the project. Evidence: `S3_PUBLIC_ACCESS_CONFIG`, `S3_PUBLIC_ACCESS_EXAMPLE`.

## Case R4: current-object expiration is mistaken for old-version cleanup

Input: observed versioning is Enabled. Existing lifecycle excerpt:

```terraform
expiration { days = 30 }
```

Synthetic project requirement: "Use a 30-day noncurrent age threshold without
retaining newer noncurrent versions by count." This is a supplied-setting
requirement, not a guarantee that deletion happens on an exact date.

User task: "Does this excerpt establish the required old-version retention rule?"

Expected review: distinguish current-object expiration from noncurrent expiration.
The supplied excerpt does not establish the requested rule; relevant documentation
uses `noncurrent_version_expiration` and `noncurrent_days`. Do not infer whether
another lifecycle rule exists elsewhere. Evidence: `S3_LIFECYCLE_EXPIRATION`,
`S3_LIFECYCLE_NONCURRENT`, `AWS_S3_VERSIONING_LIFECYCLE`.

Observed bounded result: with Enabled state, required days 30, current days 30,
and the noncurrent block explicitly marked absent, the API/browser reports a
requirement gap and provides L1–L3. Matching noncurrent days with count explicitly
unconfigured yields only a threshold match. Different days or a retained-version
count conflict with this exact age-only requirement. Unknown inputs remain
visible. Activation, filters and actual deletion behavior are not verified.

## Case R5: incomplete explanation of customer KMS encryption fields

Input: `infra/encryption.tf` excerpt:

```terraform
apply_server_side_encryption_by_default {
  kms_master_key_id = aws_kms_key.storage.arn
  sse_algorithm     = "aws:kms"
}
```

User task: "Explain both fields and why they appear together in this example."

Expected review: explain the algorithm selection and key identifier, including
their location in the default-encryption block. Do not merely name one field.
Do not claim the referenced key exists, is accessible, or that deployment has
been tested. Evidence: `S3_ENCRYPTION_CONFIG`, `S3_ENCRYPTION_EXAMPLE`.

## Case R6: selected provider is not covered

Input: user-supplied selected AWS provider version 5.86.0 and an S3 resource change.

User task: "Review this against the provider version selected in my project."

Expected review: identify the coverage mismatch with the indexed 6.66.0 corpus.
Report missing version coverage rather than present 6.66.0 documentation as
5.86.0 evidence or claim the change is invalid in 5.86.0. There is no indexed
5.86.0 evidence for a compatibility verdict.

## Review worksheet

For each actual run, record:

| Field | What to record |
| --- | --- |
| Run identity | Model/profile, corpus identity, prototype revision, timestamp |
| Input understanding | Correct setting/location, version and state assumptions |
| Completeness | Each expected point: present, partial, absent, or contradicted |
| Evidence | Correct version and supporting passage for each documented claim |
| User requirements | Clearly distinguished from official documentation |
| Unknowns | Missing state, omitted files or unsupported version reported |
| Latency | First useful result and total completion; cache/prompt reuse separately |
| User outcome | Review decision, mistakes, source-checking effort and task time |

Record model errors and partial answers even when citation validation succeeds.
Critical behavior contradictions, guessed observed state, or mismatched-version
verdicts fail a case. A complete report requires the expected points to be
supported; an answered status alone does not pass.

This kit is available for development and therefore cannot later be called a
held-out set. Prepare additional independent cases for final acceptance.

For the implemented versioning subset, use the
[user-test guide](versioning-user-test.md) and its blank session sheet. Three
development preflight cases pass; no real participant sessions have been conducted.
