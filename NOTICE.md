# Third-party content

The [MIT license](LICENSE) covers CloudRAG's own code and text. The files below belong to others and keep
their own licenses. The same goes for passages from them that are quoted in the test records in `docs/` and
`evaluation/`.

CloudRAG isn't affiliated with or endorsed by Amazon Web Services, HashiCorp, OpenAI or the other owners.

## AWS documentation

Copyright Amazon Web Services, Inc. or its affiliates. Three pages from the Amazon S3 User Guide, saved as
Markdown on 2026-09-30 and not changed:

| File | Source |
| --- | --- |
| `data/aws/DataDurability.md` | [Data protection in Amazon S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html) |
| `data/aws/security-best-practices.md` | [Security best practices for Amazon S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html) |
| `data/aws/Versioning.md` | [Retaining multiple versions of objects with S3 Versioning](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html) |

The [AWS Site Terms](https://aws.amazon.com/terms/), read on 2027-01-01, license this documentation under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and the code in it under
[MIT-0](https://opensource.org/license/mit-0). If you share these pages or a changed version of them, credit
AWS, say what you changed and use the same license.

## Terraform documentation

The files in `data/terraform/` come from
[hashicorp/terraform-provider-aws](https://github.com/hashicorp/terraform-provider-aws) v6.66.0, commit
`351a07f09bffcde77bddcc35060e3da3e9a591ee`, and aren't changed. They are under the
[Mozilla Public License 2.0](data/TERRAFORM-LICENSE.txt).

## Tokenizers

Both are under the Apache License 2.0, and each folder has a copy of it:

- `data/tokenizers/nomic-embed-text-v1.5/` from
  [nomic-ai/nomic-embed-text-v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5)
- `data/tokenizers/qwen2.5-coder-7b-instruct/` from
  [Qwen/Qwen2.5-Coder-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct)

[`data/NOTICE.md`](data/NOTICE.md) is the older note. It stays as it was because saved test records depend
on it. This file replaces what it says about AWS's terms and about the project having no license.
