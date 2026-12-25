# Wire it into the release flow
Source `resume.sh` in `release.sh` with the other parts, before any checkout. After `resolve_version`, keep the `ls-remote`, "current version is tagged" and target version checks for both paths. Then either resume, or run `check_no_release_branch` and `create_release_branch` (and `open_pr`). Both paths continue with `set_open_pr_hint`, `wait_for_green` and the rest. `check_no_open_release_pr` is replaced by the lookup in `resume.sh`, so the list is queried once. `main()` should still read as the whole release.

Update the messages: the usage text no longer says a stopped run cannot be resumed once the PR is open, and `set_open_pr_hint` / `set_unknown_merge_hint` say to run again with the same version (keeping the manual commands). `set_merged_hint` stays: merged releases are #1045. Exit codes do not change.

## Files to Change
- `scripts/release.sh` — source the part, branch `main()`, header comment.
- `scripts/release/preflight.sh` — split the preconditions between both paths.
- `scripts/release/args.sh` — usage text.
- `scripts/release/merge.sh` — open-PR and unknown-merge hints.
