# Noncurrent-version retention review

Implemented 2026-10-01 as the third bounded review in the Milestone 2 local app.
Open http://127.0.0.1:3001, choose **Retention review**, and try the current-only
expiration or matching-threshold example. The form compares explicitly supplied
settings with a user-supplied age threshold and provides inspectable sources.

The requirement is deliberately narrow: use an exact D-day noncurrent age
threshold without retaining newer noncurrent versions by count. It is not an
AWS-mandated policy, minimum/maximum retention rule, or exact deletion deadline.
`expiration.days` does not establish that noncurrent expiration is configured.
The threshold starts when a version becomes noncurrent, not at object creation.

## Input and API

`GET /api/reviews/retention/ready` verifies offline source readiness.
`POST /api/reviews/retention` accepts the strict
[request schema](../backend/schemas/RetentionReviewRequest.schema.json):

| Field | Meaning |
| --- | --- |
| `providerVersion` | User-selected full version; coverage is 6.66.0, optionally prefixed with `v` |
| `versioningState` | Supplied observed `Enabled`, `Suspended`, `Disabled`, or `Unknown` |
| `requiredNoncurrentDays` | Positive integer for the project's exact threshold, or null when unknown |
| `currentExpirationDays` | Supplied current-object `expiration.days`, or null |
| `noncurrentExpirationState` | `present`, explicitly `absent` in the reviewed proposal, or `unknown` |
| `noncurrentDays` | Supplied `noncurrent_days`, or null |
| `newerNoncurrentVersions` | Positive retained-version count, `not_configured`, or null when unknown |
| `inputLocation` | Optional label; never used to read a file |

All fields except the label are required. An absent block requires null days and
`not_configured` count. An unknown block requires both values null. A present
block may have unknown fields. Blank form numbers remain null; an omitted review
does not imply an absent block. No coercion is applied to API input. Numbers must
be positive safe integers; that JavaScript bound is not an advertised AWS limit.
Contradictory states, additional fields, zero and fractional values are rejected.

Invalid input returns 400; failed source verification returns 503 without a
finding. The existing local-origin protection and 16 KiB JSON limit apply.
Reports satisfy the [report schema](../backend/schemas/RetentionReviewReport.schema.json).
The rule is `S3_NONCURRENT_EXPIRATION_THRESHOLD`, version `1.0.0`.

## Report meanings

| Status | Meaning |
| --- | --- |
| `requirement_gap` | A supplied requirement exists and the reviewed proposal explicitly lacks the noncurrent block |
| `requirement_conflict` | Known days differ from the exact required threshold, or a configured count conflicts with the age-only requirement |
| `threshold_matches` | Enabled state, matching days, and explicitly unconfigured retained-version count; only those supplied fields match |
| `needs_information` | A requirement, observed state, block presence, days, or retained-count information is needed |
| `unsupported_version` | The selected provider version is outside coverage; no findings or mismatched citations |
| `unsupported_context` | Supplied Suspended/Disabled state is outside this prototype's Enabled-bucket comparison |

Provider coverage takes precedence, then known unsupported bucket context.
Without a project requirement, the report requests one. With a requirement,
known gaps or conflicts remain visible alongside any other unknowns. A report
matches only when all necessary inputs are explicit. Both earlier and later
day values conflict with an exact threshold; this rule does not interpret
"at least" or "no later than" policies.

The unsupported-context result does not declare a lifecycle configuration
invalid for Suspended/Disabled buckets and does not advise changing bucket
state just to obtain a result. The bounded AWS passage describes Enabled buckets.

## Verified evidence

Each request freshly validates baseline provenance and hashes, then selects
the existing registered sections directly. There is no generation, vector
search, model dependency, or answer cache in this review.

| Local citation | Existing evidence ID | Source |
| --- | --- | --- |
| L1 | `S3_LIFECYCLE_EXPIRATION` | Terraform lifecycle `expiration` block |
| L2 | `S3_LIFECYCLE_NONCURRENT` | Terraform `noncurrent_version_expiration` fields, including days and count |
| L3 | `AWS_S3_VERSIONING_LIFECYCLE` | AWS versioning/lifecycle guidance and its Important paragraph |

Terraform documentation is pinned to provider **6.66.0**, revision
`351a07f09bffcde77bddcc35060e3da3e9a591ee`, at the
[versioned lifecycle resource URL](https://registry.terraform.io/providers/hashicorp/aws/6.66.0/docs/resources/s3_bucket_lifecycle_configuration).
Its document SHA-256 is
`bda09b2ec840072ef253e1fd13e2ccd2e0f4175fe583a68e9acd5866eb10634b`.
The separate [AWS versioning guidance](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html)
is a snapshot dated `2026-09-30T03:01:35.711544Z`, document SHA-256
`3230e7606d93481c79de0102077f872a5837b4c22cdf957510b638af50176418`.
AWS snapshot metadata is not labeled as a Terraform provider version.

Source bytes, manifest identity and exact registered selectors are checked;
section hashes are derived from the verified bytes and included in the report.
Each citation opens the quote, full selected section, source version, revision,
canonical URL, and document hash. A missing-block finding cites all
three sources; day/count conflicts cite L2. The existing eight documents,
fifteen evidence labels, chunks and retrieval benchmark remain unchanged.

## Verification and measured response

Source/schema validation, **82 total tests**, and the frontend production build
pass. Eleven retention tests cover rule outcomes, combined conflicts/unknowns,
strict inputs, source tampering, offline readiness and HTTP errors. Browser
checks cover all six report statuses, both example buttons, simultaneous day
and count conflicts, citation navigation and source metadata.

With the local server running:

```powershell
npm run review:retention:verify
```

The [saved results](retention-review-results.json) contain **42 synthetic local
HTTP checks**, fourteen cases over three rounds: median **11.5 ms**, first and
maximum **60.4 ms**, minimum **5.1 ms**. Timing runs from fetch through JSON
parsing; per-report backend timing is recorded separately. These are local
development results, not browser end-to-end latency, cold-machine performance,
a broad p95 estimate, or participant feedback. Real participants: zero.

## Remaining limits

AWS state, Terraform files and other rules are not inspected. Rule activation,
filters, object coverage, overlapping rules, Object Lock and other deletion
constraints are outside this comparison. A threshold match does not establish
effective cleanup, complete lifecycle correctness, or deployment readiness.
No Terraform/AWS operation or automatic infrastructure change is performed.

This improves the response time of one bounded review workflow. Fresh generated
S3 answers still take approximately 40–58 seconds in the existing CPU setup.
Broader answer-quality evaluation, the fresh-answer inference decision, and
real-user validation remain pending before Milestone 2 acceptance.
