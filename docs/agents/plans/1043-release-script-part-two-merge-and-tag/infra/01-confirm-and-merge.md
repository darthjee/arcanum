# Confirm and squash merge

- `release/branch.sh`: record `BASE_SHA` (`git rev-parse origin/main`) before creating the branch, and create the branch from it.
- New `release/confirm.sh`: `confirm <question>` returns 0 when `ASSUME_YES=1`. Otherwise it prints the question, reads one line from stdin and returns 0 only for `y` or `yes` (any case). Empty, other or end of input returns 1.
- `release/args.sh`: `fail` also prints `MANUAL_HINT` when set (instructions to finish by hand). Update the usage: the flow goes to the tag, `--yes` skips both confirmations **including the tag, which publishes**, and the exit codes (a declined confirmation is `1`).
- New `release/merge.sh`, `merge_release_pr`:
  1. Set `MANUAL_HINT` for the open PR (merge by hand, or close it and delete the branch).
  2. `confirm`, showing version, PR URL and head SHA. Declined: exit `1`.
  3. Query again with `query_pr`: `OPEN`, head `HEAD_SHA`, `MERGEABLE`, `classify_checks` green. Otherwise exit `3` (red), `4` (conflicting) or `5`.
  4. `git fetch --quiet origin`; if `origin/main` is not `BASE_SHA`, exit `5`, saying to close the PR, delete the branch and run again.
  5. `gh pr merge "$PR_URL" -R "$REPO_SLUG" --squash --match-head-commit "$HEAD_SHA"`. Do not stop on its exit status.
  6. Poll `gh pr view --json state,headRefOid,mergeCommit` until `MERGED`, head `HEAD_SHA` and a valid merge commit SHA; set `MERGE_SHA`. A merged PR with another head, or the timeout, exits `5`. If the merge command failed and the PR is still `OPEN`, exit `5` without waiting out the timeout.
  7. Replace `MANUAL_HINT` with the after-merge one: merge commit, its URL, `git fetch origin`, `git tag -a -m <v> <v> <sha>`, `git push --no-follow-tags origin refs/tags/<v>`.
- Never delete a branch.

## Files to Change
- `scripts/release/branch.sh` — `BASE_SHA`.
- `scripts/release/confirm.sh` — new.
- `scripts/release/merge.sh` — new.
- `scripts/release/args.sh` — usage and `MANUAL_HINT`.
