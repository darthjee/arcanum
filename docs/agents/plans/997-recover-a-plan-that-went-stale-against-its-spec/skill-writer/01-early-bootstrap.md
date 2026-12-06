# Bootstrap issue-<id> early in plan-issue

In `plan-issue/steps/file_definition.md`, before `resolve_plan_paths.sh`, run `../../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id> --if-exists`:

- `STATUS=absent`: continue unchanged. The branch is created at commit time, as today.
- `STATUS=ok`: the issue file and any existing plan are now in the working tree. Continue.
- `STATUS=conflict`: resolve it the same way as "Commit and publish the plan" step 1 in `write_and_confirm.md` (link to it rather than restating it).
- Non-zero exit: **fail with** `checkout_from_main.sh`. The failed exit already releases to the safe branch.

Update the "Release the working tree" wording in the failure bullet, which today says nothing was checked out yet. In `write_and_confirm.md`, note that the later bootstrap in "Commit and publish the plan" stays and is idempotent when the branch was already checked out here.

## Files to Change
- `plan-issue/steps/file_definition.md` — the early `--if-exists` bootstrap.
- `plan-issue/steps/write_and_confirm.md` — note on the idempotent later bootstrap.
