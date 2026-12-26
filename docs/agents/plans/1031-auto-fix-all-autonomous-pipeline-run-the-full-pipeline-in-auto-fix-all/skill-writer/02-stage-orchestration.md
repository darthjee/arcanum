# Stage orchestration

New step file, read by the `auto-fix-all` coordinator after the Epic and blockers checks, replacing today's single spawn.

1. **In-progress skip.** When the current branch is `issue-<id>`, `github.sh pr-number` and `pr-state` both succeed (any state), and `blocking_questions.sh read` prints `QUESTIONS=0`, spawn only `process_one_issue.md`, without `REFRESH_ISSUE`. Skip the rest of this file.
2. **Dirty tree.** If `git -C "$REPO_PATH" status --porcelain --untracked-files=no` prints anything, print why and stop the loop: no pop, no flag, no wakeup, no handoff.
3. **Reimplement.** From `blocking_questions.sh read`, for an entry with stage `pr-closed`: take the answer from its `Answer:` line, or from `trusted_comments.sh`. Only when it clearly says to reimplement, run `github.sh cleanup-branch "$REPO_PATH" <id>`. If it refuses, relay stderr and stop the loop without popping. Never read comments any other way.
4. **Enhance.** `Agent(architect)` reading `auto-enhance-issue/steps/run.md`, `ARGUMENTS: <id>`, `REPO_PATH`, `NESTED=true`.
5. **Discuss.** The same with `auto-discuss-issue/steps/run.md`, only after enhance ends `OUTCOME=done`.
6. **Pipeline.** Spawn `process_one_issue.md` with `REFRESH_ISSUE=true`, only after discuss ends `OUTCOME=done`.

A stage ending `OUTCOME=needs-input` goes to the flag procedure with its `QUESTION=` lines. A denied stage dispatch, or a report with no `OUTCOME=` line, goes there with stage `dispatch-blocked`, naming the stage.

The config never decides whether to advance. `clear_context` keeps acting between ids only.

Relies on: [autonomous-flow.md#wrapper-design](../../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design), [autonomous-flow.md#context-clearing](../../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#context-clearing)

## Files to Change
- `auto-fix-all/steps/run_stages.md` — new.
- `auto-fix-all/SKILL.md` — Step 2 reads it.
