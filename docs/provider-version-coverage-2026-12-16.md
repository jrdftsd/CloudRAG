# AWS provider version recognition

The app declines a question about an AWS provider version that the corpus does not cover. The corpus covers 6.66.0. This check used to recognize only full versions such as `5.86.0`, so a question about "5.0" went on to generation with 6.66.0 sources. This page replaces the exact limits described in [local-rag.md](local-rag.md), whose bytes are bound by evaluation locks.

## What is recognized

Only versions attached to an explicit mention of the AWS provider: `AWS provider`, `provider aws`, `hashicorp/aws`, or "version 5.0 of the AWS provider".

| Written as | Covered by 6.66.0 when |
| --- | --- |
| `6.66.0` | It is exactly that release |
| `6`, `6.66`, `6.x` | The release starts with those numbers |
| `~>`, `>=`, `<=`, `>`, `<`, `!=`, `=`, and comma-separated combinations | The release satisfies every part |
| `5.0+`, `5.0 or later`, `7.0 or earlier` | The release is in that range |

If a question names several versions separately, each must be covered.

## Limits

- A bare whole number counts only where it reads as a version, as in "AWS provider 5, how do I". "AWS provider 3 times" is ignored. Some wordings, such as "Using AWS provider 5 how do I", are therefore missed.
- `~> 5` is read as the 5.x line. This is a cautious choice.
- In "AWS provider 6.66.0 and 5.0", the second number is missed because it has no provider mention of its own.
- Pre-release labels are ignored. Terraform core versions, S3 object versions and dates are not provider versions.
- A wide range such as `>= 5.0` is accepted because 6.66.0 satisfies it. The answer still describes 6.66.0 only.

The check still runs after corpus verification and before the cache, retrieval and generation.

## Checked on 2026-12-16

- Of four new tests, the two covering this gap failed before the fix. All four pass after it. All 304 tests, validation and the build pass.
- The old and new checks give the same result on all 219 distinct questions saved in `evaluation/`. No evaluation was rerun.
- In the running app, questions about `5.0` and `~> 5.0` were declined before retrieval. No OpenAI generation was used.

Historical evaluation verifiers reject this code change, as intended. No lock, capture or historical report changed.
