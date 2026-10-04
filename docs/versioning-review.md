# S3 versioning change review

Implemented 2026-10-01 as a bounded Milestone 2 follow-up. The default application
view now accepts an explicit versioning change and returns an inspectable report.
The existing local RAG question view remains available under **S3 questions**.

## Inputs and results

`POST /api/reviews/versioning` accepts a strict JSON object:

```json
{
  "providerVersion": "6.66.0",
  "currentState": "Enabled",
  "proposedState": "Disabled",
  "inputLocation": "infra/storage.tf"
}
```

Current state accepts Enabled, Suspended, Disabled, or Unknown. Proposed state
accepts Enabled, Suspended, or Disabled. Provider version accepts a full numeric
version with an optional leading `v`; only 6.66.0 is covered. The optional
200-character input location is a display label: no file is opened or parsed.
State and version are supplied by the user. They are not detected from AWS,
Terraform state, a lock file, or a repository.

| Status | Meaning |
| --- | --- |
| `restriction_detected` | Supplied Enabled/Suspended → Disabled matches the documented restriction |
| `needs_information` | Current state is Unknown; observed state or creation/import context is needed |
| `unsupported_version` | Selected version is outside the reviewed corpus; no version-specific finding or citation is returned |
| `no_restriction_detected` | This one condition did not match; configuration and deployment are not approved |

An unsupported version takes precedence over unknown state. Unknown state is
reported conservatively for every proposed state. Reports include the original
input, explanation, missing information, review limits, rule identity, timing,
and verified evidence when covered. Invalid input returns HTTP 400; failed source
verification returns HTTP 503 with an error rather than a review finding.
The existing local-origin check and 16 KB request-body limit apply.

## Reviewed rule and evidence

Method is `documented_rule`, rule ID `S3_VERSIONING_NO_RETURN_TO_UNVERSIONED`,
version `1.0.0`. This is a deterministic interpretation of the versioning warning
in registered evidence `S3_VERSIONING_CONFIG`, not a generated answer.

The warning states that Disabled is intended for creating/importing resources
corresponding to unversioned buckets, and updating Enabled/Suspended to Disabled
results in errors because S3 does not support returning to an unversioned state.
The report preserves the exact note and full registered section under source V1.

Document: `terraform-aws-s3-bucket-versioning`, provider v6.66.0, revision
`351a07f09bffcde77bddcc35060e3da3e9a591ee`. Reviewed document SHA-256:
`b9c4739abb99f78ebbaeacb61bfb85ef739cb7f2283d284ae448d4af77f9d091`.
The rule pins this byte hash independently of the manifest. Each review validates
the complete baseline, re-reads the versioning document, verifies its reviewed
hash/version/evidence identity, and extracts the registered warning. A changed
document and a correspondingly changed manifest hash still fail the rule pin.
No source bytes, evidence labels, chunks, embeddings, rankings, or benchmark
questions were changed for this feature.

## Runtime and measured performance

The rule selects its known source directly. It does not use vector search,
Ollama generation, the answer cache, or the collection lock. The review readiness
endpoint is `GET /api/reviews/versioning/ready`; it verifies the corpus offline.
Tests verify review operation when the generation provider is unavailable.
The shared application still loads its existing chat tokenizer assets at startup.

```powershell
npm run build
npm start
# In a second terminal, with the local app listening on port 3001:
npm run review:verify
```

The run recorded in [versioning-review-results.json](versioning-review-results.json)
made 36 sequential state-pair requests on the local development computer:

| Measurement | HTTP response time |
| --- | --- |
| First measured request | 61.1 ms |
| Median | 10.6 ms |
| Minimum | 5.1 ms |
| Maximum | 61.1 ms |

All 12 state pairs were exercised three times, plus unsupported-version and
malformed-input checks. Timings measure fetch through JSON parsing; server timing
is recorded separately. These are synthetic development checks on a running app,
with possibly warm filesystem caches, not representative user research or cold
machine performance. No population p95 or general RAG latency claim is made.
Fresh generated questions still take about 40–58 seconds on the current CPU.

## Verification and limits

Source/schema validation, 61 backend tests, and production UI build pass. Review
tests cover both restricted transitions, unknown state, unsupported versions,
every state pair, malformed input, source drift, origin/body limits, model
unavailability, and visible source-verification failures. Browser checks cover
all four report statuses and opening the exact source passage.

This is one rule with explicit form fields. Arbitrary Terraform parsing,
provider detection, project requirements, public-access review, lifecycle review,
encryption review, and suggested code changes remain future work. No Terraform
or AWS command is executed. A no-match result is not a complete review.

The next product check is to try this bounded workflow with potential users and
record whether the report helps them make the correct review decision. The
synthetic [validation kit](review-validation-kit.md) supplies development cases;
it is not a held-out evaluation. Other rules require their own source review and
acceptance cases before implementation.
