# S3 public-access project-requirement review

Implemented 2026-10-01 as a second bounded Milestone 2 follow-up. Open the local
app and choose **Public-access review**. The review compares four explicit proposed
bucket-level flags with a selected project requirement and explains their behavior
using pinned provider documentation. No model generation, vector search or answer
cache is used by this path. The versioning review and general question view remain.

## Input contract

`POST /api/reviews/public-access` accepts:

```json
{
  "providerVersion": "6.66.0",
  "projectRequirement": "all_four_enabled",
  "proposedFlags": {
    "block_public_acls": true,
    "block_public_policy": true,
    "ignore_public_acls": false,
    "restrict_public_buckets": true
  },
  "inputLocation": "infra/storage.tf"
}
```

Provider version is a full numeric version with optional leading `v`; coverage is
6.66.0 only. Project requirement accepts `all_four_enabled` or `not_specified`.
The requirement is selected by the user, not derived from an AWS rule or from an
upstream example. It is the only project requirement this prototype supports.
Free-text policy interpretation and per-flag project policies remain future work.

All four proposed flag keys are required. Each value must be a JSON boolean or
`null` for Unknown. String booleans, numeric coercion and extra properties are
rejected. The UI starts with no requirement and all flags unknown. Missing values
are not filled from Terraform defaults or guessed deployed settings. The optional
input location is a label (maximum 200 characters), not a path to open or parse.
No current-state field is accepted; this reviews the proposal, not a detected diff.

## Findings and incomplete inputs

| Result | Meaning |
| --- | --- |
| `unsupported_version` | No covered provider documentation; no per-flag finding or citation is returned |
| `needs_information` | Project requirement is unspecified, or some values are unknown and no known conflict was found |
| `requirement_conflict` | At least one supplied false value conflicts with the user's all-four-enabled requirement; unknowns remain listed |
| `requirement_met` | All four supplied values are true and match that one supplied requirement |

Version coverage takes precedence. Without a selected requirement, per-flag
comparisons are `not_evaluated`; documentation is still inspectable. With the
selected requirement, each flag is `conflict`, `matches_requirement`, or `unknown`.
Known conflicts are retained when other values are unknown, so incomplete input
does not hide an established project conflict. Each unknown appears under missing
information. Reports label `requirementOrigin` as `user_supplied`.

False alone does not prove a bucket is public. A matched requirement does not
prove effective access, approve deployment, or establish a complete security review.
AWS/account/access-point settings, policies, ACLs and other context are not inspected.
This bucket-level resource is not for S3 directory buckets, as stated in the pinned
document. No Terraform or AWS command is executed and no project configuration is
changed by submitting a review.

## Flag explanations and provenance

Each result explains the flag's behavior **when enabled**, separately from its
proposed value and project-requirement comparison. In particular, ignoring public
ACLs does not prevent new public ACLs from being set or remove persisted ACLs.
Blocking public ACLs and ignoring them are not conflated. The public-policy and
restricted-bucket explanations retain the distinction between existing policies,
new PUT policy calls, and restrictions when a bucket has a public policy.

Source P1 is `S3_PUBLIC_ACCESS_CONFIG`, with full Argument Reference and exact
per-flag bullet quotes. Each flag citation opens P1 with that flag's quote.
Source P2 is `S3_PUBLIC_ACCESS_EXAMPLE`, preserving the fenced Terraform example.
The UI labels the example as documentation, not the user's project policy or a
tested suggested replacement. Source links, heading paths, revision, document
and section hashes accompany both sources.

Document `terraform-aws-s3-bucket-public-access-block` is pinned to provider
v6.66.0, revision `351a07f09bffcde77bddcc35060e3da3e9a591ee`, SHA-256
`5b62bf9fd5a6d80f44d7a1aecaf7d4f8f6cc5ebe5411e98429a7321d4024ec90`.
Method is `documented_rule`; rule `S3_PUBLIC_ACCESS_PROJECT_REQUIREMENT`, version
`1.0.0`. The rule independently pins document bytes, version, revision, URL and
registered evidence selectors. Every review validates the baseline and re-reads
the source. Changing bytes and replacing the manifest hash together still fails
the reviewed rule identity. Vendored bytes, evidence registry, embeddings,
rankings and the original benchmark are unchanged.

`GET /api/reviews/public-access/ready` verifies the sources offline. Invalid input
returns HTTP 400; source verification failure returns HTTP 503 with an error, not
a matched-requirement finding. Existing local-origin and 16 KB JSON limits apply.
The shared app still loads chat tokenizer assets during startup, but this review
does not call Ollama, Qdrant or the generation provider.

## Measured development checks

```powershell
npm run validate
npm test
npm run build
npm start
# In another terminal, with the local app listening on port 3001:
npm run review:public-access:verify
```

All 71 backend tests pass. Ten new review tests cover the R3 conflict, all-true
matching, unknown/partial conflicts, absent requirement, all 81 flag combinations,
wrong versions, malformed input, source drift, model unavailability, local origin
and body limits, and visible source failure. Existing versioning and chat tests pass.
Source/schema validation and production build pass.

The live run in [public-access-review-results.json](public-access-review-results.json)
checks all 81 combinations both with and without the requirement: **162 synthetic
requests**, plus unsupported-version and string-boolean rejection checks.

| Local HTTP measurement | Time |
| --- | --- |
| First measured request | 51.4 ms |
| Median | 8.8 ms |
| Maximum | 51.4 ms |

Timings include fetch through JSON parsing against an already running local app;
server time is recorded separately. Filesystem caches may be warm. These are
development checks, not real-user sessions, cold-machine guarantees or population
p95. The original versioning timing report is retained. General generated chat
latency remains about 40–58 seconds on the current CPU.

Browser checks cover the initial unspecified requirement, demo conflict, all-true
matching, an unknown flag, unsupported provider coverage and both source views.
User testing remains pending because no participants are available. Automated
cases establish the bounded behavior, not observed usefulness or product uniqueness.
