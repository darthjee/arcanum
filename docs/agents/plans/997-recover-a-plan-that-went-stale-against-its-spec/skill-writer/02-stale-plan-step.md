# Add the stale-plan step to plan-issue

Add `plan-issue/steps/stale_plan.md` and reach it from `file_definition.md`: on `PLAN_EXISTS=true`, after "Resolve the spec" and before skipping to "Present an overview". The step runs `../../arcanum/_lib/plan_recovery.sh "$REPO_PATH" <id> <PLAN_DIR>` (resolved relative to the step's directory) and branches on the exit code. It only relays the output and answers the fallbacks. It never edits stamps or deletes plan files by hand.

- **Exit `0`, `STALE=false`**: continue to "Present an overview", as today.
- **Exit `0`, `CHOICE=keep`**: continue to "Present an overview". Tell the user the plan will still fail the fix-step preflight.
- **Exit `0`, `CHOICE=restamp`**: relay `RESTAMPED=` and `REVISION=`, then continue to "Present an overview". The modified files are committed by "Commit and publish the plan" (its `git status --porcelain` check sees them).
- **Exit `0`, `CHOICE=replan`**: read the old plan files first, for context only. Then continue down the new-plan path as if `PLAN_EXISTS=false` (identify the project folder, analyze, write and stamp a new plan). `commit_plan.sh` stages the directory, so the removed old files are committed together with the new plan.

  Ordering: reading the old plan before the removal means the step must read `PLAN_DIR`'s files before any option is chosen. That is already done, because `file_definition.md` reads the existing plan on `PLAN_EXISTS=true`.
- **Exit `3` (chat)**: talk it through. Re-plan and re-stamp happen only by re-invoking with `--replan` / `--restamp`.
- **Exit `4` (`FALLBACK=chat`)**: run `plan_recovery.sh ... --diff` and show its output, then the `MESSAGE=` lines. Ask one `AskUserQuestion` built only from the `OPTION=` lines, in order. Map `replan` / `restamp` to a re-invocation with the matching flag, `keep` to `CHOICE=keep`, and `chat` to exit `3`. A free-text answer counts as chat, and a dismissal as `keep`.
- **Exit `2`**: the action flag was rejected. Relay stderr and return to the menu (re-invoke with no flag).
- **Exit `1`**: **fail with** `plan_recovery.sh`.
- **Exit `130`**: take the declined exit, like the spec dialogue's abort.

## Files to Change
- `plan-issue/steps/stale_plan.md` — new step.
- `plan-issue/steps/file_definition.md` — call the new step on `PLAN_EXISTS=true`.
- `plan-issue/steps/write_and_confirm.md` — mention restamped or replanned files in "Commit and publish the plan" (no new mechanics).
