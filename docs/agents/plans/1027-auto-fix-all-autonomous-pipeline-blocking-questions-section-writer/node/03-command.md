# The three operations

Add the command with `write`, `read` and `resume` methods and register the three entrypoints.

- Validate the id and the JSON inputs (questions file, `--answers` file) before any GitHub call where possible.
- Print `QUESTIONS=`, `ENTRY=<json>`, `MOVED=`, `UNANSWERED=`, `POINTER=` and `WARNING=` as the issue defines.
- On a `write` fetch or push failure, and a `resume` push failure, print the `ENTRY=` lines and exit `1`: throw `DispatchFailure` (it carries stdout and an exit code) and still report the reason on stderr.
- `--answers` fills only blank answers; an unknown number is invalid input.
- Resume with no section does not push.

Relies on: [where the question is written](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written), [how re-queuing resumes](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes), [testing](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## Files to Change
- `core/lib/commands/shared/BlockingQuestions.js` — new command.
- `core/lib/core/commands.js` — three registry entries and the header list.
- `core/spec/lib/commands/shared/BlockingQuestions_spec.js` — operations, double write, pointer preservation, failed-write output.
- `core/spec/bin/blockingQuestionsEngineDispatch_spec.js` — routing through the real shim, like `issueBodyPushEngineDispatch_spec.js`.
- `core/spec/support/utils/fakeGithubApiFetchPreload.js` — a fake-fetch mode for it.
