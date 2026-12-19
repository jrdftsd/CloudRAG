# CI

GitHub Actions checks every pull request and every push to `main`. The workflow is `.github/workflows/ci.yml`.

| Job | What it does |
| --- | --- |
| Validate, test and build | Installs from `package-lock.json`, then runs `npm run validate`, `npm test` and `npm run build` |
| Build and start the Docker image | Builds the image, starts it, and checks that the three review tools report ready |

## Limits

- CI uses no secrets. It makes no OpenAI request and does not run Ollama or Qdrant, so it does not check retrieval, live answers or answer quality.
- The image job sets a placeholder OpenAI key because the app needs one to start. The job calls only the offline review endpoints.
- It does not run the frozen evaluations or their historical verifiers. Those are expected to reject later code changes.
- It does not block merging by itself. That needs a branch protection rule on GitHub.
- It does not deploy anything.

## Choices

- Actions are pinned by commit, and the workflow has read-only access to the repository.
- Node matches the version in the `Dockerfile`. Change both together.
- The test job downloads the full Git history and creates a local branch. Some evaluation tests read older commits and clone from a branch.

Run the same checks locally with `npm ci`, `npm run validate`, `npm test` and `npm run build`.
