# Refresh input in the per-issue pipeline

Add an opt-in `REFRESH_ISSUE=true` input to `process_one_issue.md`, off by default.

When set, right after the branch bootstrap (step 1) and before `auto-new-issue` runs (step 2):

1. Remove any existing `docs/agents/issues/<id>-*.md` / `<id>_*.md` file, so a title change never leaves two.
2. Write the live body with `../../discuss-issue/scripts/github.sh fetch "$REPO_PATH" <id>`. A body that is only `null` counts as a failure: report `OUTCOME=blocked AGENT=architect`.
3. When the path has changes (`git -C "$REPO_PATH" status --porcelain -- docs/agents/issues`), commit with `../../auto-new-issue/scripts/commit_issue.sh`. When it has none, skip the commit.

`auto-new-issue` then finds `STATUS=existing` and writes nothing. This covers both a stale file on a reused branch and a fresh branch, where `auto-new-issue` would otherwise restructure the refined body and push it over `## Autonomous decisions` and `## Follow-ups`.

A failed fetch or commit reports `OUTCOME=blocked AGENT=architect ACTION="<error>"`. An existing plan is kept.

Relies on: [blocker-handling.md#how-re-queuing-resumes](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes)

## Files to Change
- `auto-resolve-issue/steps/process_one_issue.md` — the `REFRESH_ISSUE` input. Also reword the text that says the coordinator asks the user, since `auto-fix-all` now flags instead.
