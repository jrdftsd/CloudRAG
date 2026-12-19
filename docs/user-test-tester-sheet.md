# CloudRAG: tester sheet

Thank you for trying CloudRAG. It checks a few Amazon S3 settings written in Terraform, and answers S3 questions from official documentation.

- This takes about 20 minutes.
- We are testing the app, not you. If something is confusing, that is useful to know.
- Please say what you are thinking as you go.
- All the situations are made up. Nothing you do here changes a real AWS account.
- Do not type passwords, keys, or private company information. S3 questions are sent to OpenAI.

## Tasks

Choose the tool from the buttons at the top of the page. After each task, say **what the result means** and **what you would do next**.

**1. Versioning review.** Your project uses AWS provider 6.66.0. A bucket has versioning **Enabled**. A teammate wants to change it to **Disabled**. Would you go ahead?

**2. Versioning review.** Same provider. A teammate wants versioning set to **Disabled** on another bucket, but nobody knows its current state. What can you decide?

**3. Public-access review.** Your project requires **all four** public-access flags to be on. The proposal turns on every flag except `ignore_public_acls`, which is **false**. Is the proposal acceptable for your project?

**4. Retention review.** A bucket has versioning **Enabled**. Your project wants **old versions** of files to expire after **30 days**. The proposal sets current-object expiration to **30 days** and has **no** noncurrent expiration block. Does it do what your project wants?

**5. S3 questions.** Ask: *How do I enable S3 versioning in Terraform?* Then find where the answer came from.

**6. S3 questions.** Ask one S3 question of your own. Did the answer cover everything you asked?

## Your feedback

| Task | How easy was it? (1 hard, 5 easy) | What was confusing or wrong? |
| --- | --- | --- |
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |
| 6 | | |

1. What was the most confusing part?
2. Did you trust the results? Why or why not?
3. What was missing?
4. When would you use this, if ever? What would you use instead?
