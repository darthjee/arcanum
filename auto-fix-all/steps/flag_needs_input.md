# Flag an Issue as Needing Input

The one procedure for every blocking stop of the queue: it writes the question onto the issue, labels it `Needs Input` and moves on. Read by the `auto-fix-all` coordinator for the id `<id>`, from [run_stages.md](run_stages.md) and from [Step 3](../SKILL.md#step-3--react-to-the-outcome). Never ask the user anything.

Every script path below is relative to this file's directory.

## Questions per stop

| Stop | `stage` | `question` |
| --- | --- | --- |
| Enhance or discuss ends `OUTCOME=needs-input` | from each `QUESTION=` line | from the line (keep its `pr`, when it has one) |
| A question still unanswered when [resuming with enhance and discuss skipped](run_stages.md#5-resume-blocking-questions) | from each `ENTRY=` line | from the line (keep its `pr`, when it has one) |
| A script failure in that same resume | none: the section is still in the body | none: skip step 1 of the procedure |
| `OUTCOME=closed` | `pr-closed` | whether to reimplement or abandon the issue, with the PR number |
| `OUTCOME=blocked` | `dispatch-blocked` | names the agent and the action |
| A denied stage dispatch, or a report with no `OUTCOME=` line | `dispatch-blocked` | names the stage (`enhance`, `discuss` or `pipeline`) |
| `OUTCOME=ci-stuck` | `ci-stuck` | names the checks and the matching config remedy; the PR stays open |

Every question you write yourself (the rows below the resume ones) ends by telling the user to write an answer under `Answer:` before re-queuing:

- `pr-closed`: answer `reimplement`, then re-queue. To abandon, nothing needs to be re-queued.
- `dispatch-blocked`: answer e.g. `retry` once the permission is granted or the cause is fixed.
- `ci-stuck` with named checks: the remedy is an `auto-fix-all.ignored_check_patterns` entry for the check (e.g. via `arcanum config`), or resolving it on the CI provider. Answer e.g. `retry`.
- `ci-stuck` with `CHECKS=""` (no check-run was ever registered): the remedy is `auto-fix-all.ci_configured: false`, when the repository has no CI. Answer e.g. `retry`.

Include `pr` whenever there is a PR: the `PR_NUMBER=` of the outcome, or else the number printed by `../scripts/github.sh pr-number "$REPO_PATH"` when the current branch is `issue-<id>`. Omit it when unknown.

## Procedure

1. Write the questions as JSON, `[{"stage": "...", "question": "...", "pr": <n>}]`, to a file outside the repo (scratchpad or `mktemp`), with your file tools. Then run:

   ```bash
   ../../arcanum/_lib/blocking_questions.sh write "$REPO_PATH" <id> <questions_json_file>
   ```

   If it fails, print the questions in your output and go on.
2. Add the label, and change no other:

   ```bash
   ../scripts/github.sh add-tag "$REPO_PATH" <id> needs_input
   ```

   If it fails, note it for Step 4's summary and go on.
3. Follow [Release before a skip](../SKILL.md#release-before-a-skip).
4. Pop the id:

   ```bash
   ../scripts/queue.sh pop "$REPO_PATH"
   ```

5. Remember `<id>` as `needs input`, with a short reason and the PR URL if any, for Step 4's summary. Then run [Checks after a pop](../SKILL.md#checks-after-a-pop).

A flagged id has left the queue and is never retried automatically: the user answers, then re-queues it.
