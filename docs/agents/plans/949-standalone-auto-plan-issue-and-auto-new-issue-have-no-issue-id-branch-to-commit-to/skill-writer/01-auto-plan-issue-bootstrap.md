# Bootstrap the branch in auto-plan-issue

In `auto-plan-issue/steps/run.md` Step 1, after the issue ID is parsed and **before** `resolve_plan_paths.sh`, run `../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id>`. The issue file committed on `issue-<id>` (by `discuss-issue`, for example) is visible only after this checkout.

- Run it on every run, nested or not, and explain why: it is idempotent, mirrors `auto-fix-issue` Step 1, and covers the `discuss-issue` clearing handoff, which runs a top-level `/auto-plan-issue` while already on `issue-<id>`.
- **`STATUS=conflict`**: same handling as `plan-issue/steps/write_and_confirm.md` step 1 (responsible-agent selection from `auto-resolve-issue/steps/handle_comment.md`, then `git -C "$REPO_PATH" add` + `git -C "$REPO_PATH" commit` with no message, no user interaction). If unresolved, **fail with** `checkout_from_main.sh (merge conflict)` with `--issue <id>`.
- A non-zero exit → **fail with** `checkout_from_main.sh` with `--issue <id>` (plus `--nested` when `NESTED=true`).
- No numeric id parsed → keep the current behavior: fail as `resolve_plan_paths.sh` does today, without checking anything out.
- **Top-level failed exits after the checkout** (Steps 2–5 and the conflict failure): add a release to the safe branch, `../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"`, to [Failed exits](#failed-exits), so every non-chaining top-level run ends on the safe branch (the rule `skill-finish.md` states for `auto_next.sh`). Nested runs never release: their caller owns the branch. Also leave the success paths unchanged: both success exits (plan written, `PLAN_EXISTS=true`) already go through [Auto-next](#auto-next), whose `auto_next.sh` pushes, marks `Ready`, and chains or releases when HEAD is `issue-<id>`. That branch check now passes on standalone runs.

## Files to Change
- `auto-plan-issue/steps/run.md` — new bootstrap sub-step in Step 1 (before `resolve_plan_paths.sh`) with conflict/failure handling; top-level release in "Failed exits".
