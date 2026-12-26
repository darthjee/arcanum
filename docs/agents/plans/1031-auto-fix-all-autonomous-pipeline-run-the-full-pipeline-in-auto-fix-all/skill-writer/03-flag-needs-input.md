# Flag instead of asking

New step file with the one flag procedure, then wire every stop to it.

1. Write the questions as JSON (`[{"stage","question","pr"}]`, `pr` omitted when unknown) to a file outside the repo, and run `../arcanum/_lib/blocking_questions.sh write "$REPO_PATH" <id> <file>`. On failure print the questions and go on.
2. `scripts/github.sh add-tag "$REPO_PATH" <id> needs_input`. Note a failure in the summary. Change no other label.
3. "Release before a skip".
4. `scripts/queue.sh pop "$REPO_PATH"`.
5. The same `finish_on_empty_queue` then `clear_context` checks as the `merged` branch (link to them, do not copy).

Stops:

| Outcome | stage | Question |
| --- | --- | --- |
| stage `needs-input` | from the `QUESTION=` line | from the line |
| `closed` | `pr-closed` (with PR) | reimplement or abandon |
| `blocked AGENT=` | `dispatch-blocked` | names the agent and the action |
| `ci-stuck` | `ci-stuck` (with PR) | names the checks and the config remedy (`ignored_check_patterns`, or `ci_configured: false` when `CHECKS` is empty); the PR stays open |

Each coordinator-written question tells the user to write an answer under `Answer:` (for example `retry`) before re-queuing. `spec-blocked` is unchanged.

In `SKILL.md`: drop the three user questions and their Retry/Skip/Reimplement options; update the frontmatter `description` and the intro; add `needs input` (reason, PR URL if any) to Step 4's summary; state that the skill never asks mid-queue.

Relies on: [blocker-handling.md#which-stops-are-flagged-and-skipped](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#which-stops-are-flagged-and-skipped), [blocker-handling.md#where-the-question-is-written](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written), [blocker-handling.md#queue-mechanics](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#queue-mechanics)

## Files to Change
- `auto-fix-all/steps/flag_needs_input.md` — new.
- `auto-fix-all/SKILL.md` — outcome handling, description, summary.
