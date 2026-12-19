# CloudRAG: host guide

For the person running the test. **Do not show this page to the tester**, because it has the answers. Give them the [tester sheet](user-test-tester-sheet.md).

Status: no sessions have been run. Testers so far: zero.

## Who to ask

One or two people are enough to start. They should know a little about AWS or Terraform. Otherwise you will mostly learn that S3 is confusing, not whether the app is.

## Before they arrive

1. Open Docker Desktop and make sure Ollama is running.
2. From the project folder, run:

   ```powershell
   docker compose up -d --build
   ```

3. Open http://127.0.0.1:3001 and click **S3 questions**. Wait until the sidebar says "Answer services ready".
4. Refresh the page so the tester starts fresh, and open or print the tester sheet.

They use your computer while you watch. The address works only on that computer. Keep `.env.local` closed, because it holds your OpenAI key. Each new S3 question uses a small amount of paid OpenAI usage. The three review tools are free.

## During the test

- Let them read, click, and decide on their own. Stay quiet for a while when they get stuck.
- If you help, write down what you helped with.
- Ask the same two things after each task: "What does this mean?" and "What would you do next?"
- Write down their own words. Do not record names or personal details. Call them P1 and P2.
- Do not point out the sources or the "Try…" example buttons. Note whether they find them.

## Answers

| Task | The app should show | They should understand | Warning sign |
| --- | --- | --- | --- |
| 1 | Documented restriction | Do not go ahead. A bucket cannot return to the unversioned state. | They go ahead, or think the app looked at a real bucket |
| 2 | More information needed | They cannot decide until they know the bucket's current state. | They guess the state, or say it is always wrong |
| 3 | Project requirement conflict | It breaks the project's own rule. It does not prove the bucket is public. | They say "the bucket is public" |
| 4 | Requirement not established | No. The 30 days applies to current files, not old versions. | They think the two 30s match, so it is fine |
| 5 | An answer with Terraform code and source labels such as [C1] | They open a source and can say where the answer came from. | They cannot find the source |
| 6 | An answer, or "Insufficient evidence" | They notice whether every part of the question was covered. | They trust an incomplete answer |

For task 6, the app covers only eight S3 documents, so declining is often correct. Check its answer against the sources afterwards. Broad S3 questions are still experimental.

## Afterwards

1. Fill in one copy of this for each tester. Keep it in your private notes, not in the project.

   | Task | Understood? (yes / partly / no) | Help given | What they said or did |
   | --- | --- | --- | --- |
   | 1 | | | |
   | 2 | | | |
   | 3 | | | |
   | 4 | | | |
   | 5 | | | |
   | 6 | | | |

2. Run `docker compose down` to stop the app. Do not add `-v`, because that deletes the stored index.
3. Fix first anything that led someone to a wrong decision, then anything that confused both testers.

One or two testers can show you problems. They cannot prove the app is accurate or easy for everyone, so describe the results that way.

For a longer versioning-only session that compares CloudRAG with a tester's usual tools, see the earlier [versioning user-test guide](versioning-user-test.md).

## Checked on 2026-12-20

Tasks 1 to 4 gave the results above in the running app. The exact task 5 question was answered correctly with sources in a live check on 2026-12-16 and was not asked again. Task 6 depends on the tester.
