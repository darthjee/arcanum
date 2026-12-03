# Skill-writer Plan: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

Main plan: [plan.md](plan.md)

## Shared contracts

- The script outputs `passed` / `failed` / `stuck` / `pending` / `timeout` (see [Output contract](plan.md#output-contract-stdout-exit-code-stays-0-for-every-outcome)).
- The architect report `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<names>"` (see [Architect outcome](plan.md#architect-outcome-process_one_issuemd--coordinators)).

## Implementation Steps

### Step 1 — `process_one_issue.md`

On both the review-approved path (`wait_ci.sh`) and the shipit path (`wait_ci_and_merge.sh`):

- Reword the **NEVER poll** note. Still never use `ScheduleWakeup` or a self-waking loop. The script now returns within ~9 minutes, so keep `timeout: 600000`, and on `pending` call the same script again immediately, inline. Polling stays the script's job.
- Add branches:
  - `pending`: re-call.
  - `stuck` / `timeout`: stop processing this issue and report `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<names from lines 2+>"`, leaving the PR open. No agent dispatch, no merge.
- `failed` and `passed` stay unchanged.

### Step 2 — Coordinators

In both `auto-resolve-issue/SKILL.md` and `auto-fix-all/SKILL.md`:

- Add `OUTCOME=ci-stuck …` to the list of outcomes in the architect `Agent(...)` prompt.
- Add a `### OUTCOME=ci-stuck` section, modelled on `blocked`, that asks with `AskUserQuestion`. The question names the PR, the reason and the checks, and suggests adding an `auto-fix-all.ignored_check_patterns` entry (e.g. via `arcanum config`) or resolving the check on the provider. The options are:
  - **Retry**: re-spawn the architect, which resumes on the existing branch/PR.
  - **Skip** (`auto-fix-all`: `queue.sh pop`, as `blocked`'s skip does) or **Stop** (`auto-resolve-issue`: `declined` report with `--pr <n>`).
- Update the frontmatter `description` and the closing "Do not ask for confirmation … except" sentences, so they list the CI-stuck case as the third question.

## Files to Change

- `auto-resolve-issue/steps/process_one_issue.md`: pending re-call, `ci-stuck` outcome, reworded NEVER-poll note.
- `auto-resolve-issue/SKILL.md`: prompt outcome list, new section, description, closing sentence.
- `auto-fix-all/SKILL.md`: same as above.

## Notes

- `skill-reviewer` should confirm no inline bash logic was added. The `pending` re-call is a plain repeated script call.
- `handle_comment.md`'s reference to returning to the `wait_ci.sh` step needs no change.
