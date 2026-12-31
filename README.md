# CloudRAG

CloudRAG helps you check Amazon S3 settings in Terraform against the official documentation. It reviews a
few risky changes, answers questions about S3, and shows the source of everything it says. You type in the
settings: it doesn't read your files or connect to AWS. It runs on your own computer.

It is a prototype. The three review tools are finished within their documented limits. The question page is
**experimental**: AI agents have graded its answers, but no independent person has, and it still refuses
some questions it could answer. Check the sources before you change anything important.

![The versioning review showing that a bucket with versioning enabled can't go back to Disabled](docs/images/versioning-review.png)

## What it does

| Tool | What it checks | Uses AI |
| --- | --- | --- |
| [Versioning review](docs/versioning-review.md) | Whether a versioning change is allowed. For example, a bucket can't go back to `Disabled` | No |
| [Public access review](docs/public-access-review.md) | The four public access settings against your own requirement | No |
| [Retention review](docs/retention-review.md) | Whether old object versions are set to expire after the number of days you require | No |
| [S3 questions](docs/local-rag.md) | Questions about S3, using eight documentation pages | Yes |

The reviews cover AWS provider 6.66.0. A review that finds nothing doesn't mean a change is safe to deploy.

## Try the review tools

You need [Node.js](https://nodejs.org) 22.12 or newer. You don't need an API key, a database or an AI model.

```sh
npm ci
npm run build
npm run start:local
```

Open http://127.0.0.1:3001. The **S3 questions** page needs the extra setup below.

## Ask S3 questions

You also need:

- [Docker](https://www.docker.com/products/docker-desktop/), for the search database
- [Ollama](https://ollama.com), for searching the documentation on your computer
- an OpenAI API key. A question costs about 0.2 US cents

**Your question and the documentation passages are sent to OpenAI.**

1. Create a file named `.env.local` in the project folder with your key. Git ignores this file.

   ```text
   OPENAI_API_KEY=your-key
   ```

2. Set up search. You only do this once.

   ```sh
   npm ci
   ollama pull nomic-embed-text:v1.5
   docker compose -f compose.db.yaml up -d
   npm run ingest
   ```

3. Start the app, open http://127.0.0.1:3001 and choose **S3 questions**.

   ```sh
   npm run build
   npm start
   ```

You can also [run everything in Docker](docs/docker-app.md), or use a
[local model](docs/local-rag.md) without OpenAI. Answers from the local model don't
get the checks in step 3 below. To stop the database, run `docker compose -f compose.db.yaml down`. Don't
add `-v`, because that deletes the search index.

## How answers work

1. The app searches 25 passages from five Terraform AWS provider 6.66.0 pages and three AWS pages.
2. The model picks passages. It can't write an answer, so you only see text copied from the documentation.
3. Separate checks ask whether those passages answer the question, and whether it is about Amazon S3.
4. If a check says no, the app declines instead of guessing.

## How well it works

The last test had 60 new questions. The app got 26 of the 30 it should answer right, and it answered none
of the 30 it should decline. Nothing it showed was misleading. AI agents wrote the questions and graded the
answers.

The last formal evaluation, v13, tested an older version and **didn't pass**: 14 of 18 everyday questions
and 4 of 6 hard ones were right, and two answers were misleading. Those problems led to later fixes, and the
current version hasn't had a formal evaluation. Read [the v13 report](docs/answer-acceptance-v13-agent-review-2026-12-31.md),
[the latest test](docs/wrong-refusals-correction-2026-12-31.md) and
[the full project history](docs/project-history.md), which includes every failed evaluation.

## Work on the code

```sh
npm run validate
npm test
npm run build
```

[CI](docs/ci.md) runs the same three checks. They don't call OpenAI and don't measure answer quality.

Clone the repository with `git clone -c core.autocrlf=false -c core.eol=lf`, because the saved evaluations
depend on exact line endings.

| Folder | Contents |
| --- | --- |
| `backend/` | Server, search, answers, review rules and tests |
| `frontend/` | The React app |
| `data/` | The eight documentation pages, with checksums |
| `docs/` | How each part works, and the results of every test |
| `evaluation/` | Question sets and the locks that keep them unchanged |

Start with [the architecture](docs/architecture.md). [AGENTS.md](AGENTS.md) has the rules for AI coding
agents.

## License

The code is under the [MIT license](LICENSE). The AWS and Terraform documentation and the tokenizers have
their own licenses, listed in [NOTICE.md](NOTICE.md).
