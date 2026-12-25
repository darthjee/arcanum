# Add resume_merged.sh and wire it in

New part, `resume_merged_release`, in the style of `release/resume.sh` (header listing globals and functions, read-only apart from fetching). It sets `RESUMING_MERGED` (0/1).

1. Return with 0 when origin has the tag `CURRENT_VERSION`.
2. List with `gh pr list -R "$REPO_SLUG" --state merged --head release/$CURRENT_VERSION` and `--json headRefName,isCrossRepository,url,baseRefName,headRefOid,mergeCommit`. Keep only same-repo PRs whose branch is exactly `release/$CURRENT_VERSION`. A failed or malformed answer exits 1.
3. No match: return with 0, so the current "Tag it first" refusal still applies.
4. Otherwise refuse (exit 1, with the PR URL and a hint) when:
   - more than one PR matches;
   - `--patch`, `--minor` or `--major` was given (say to run `release.sh <current>`);
   - the explicit version differs from the current one (same hint);
   - `--dry-run` was given;
   - origin has a semver tag higher than the current version (`is_greater_version` over `REMOTE_REFS`);
   - the base is not `main`, the URL is not of this repository (`is_release_pr_url`), or the head is not a SHA;
   - there is no merge commit SHA yet (say to try again).
5. Fetch `refs/pull/<N>/head` (N taken from the validated URL), check the head commit is present, and set `BASE_SHA` to its first parent. Never derive it from the merge commit.
6. Set `MERGE_SHA`, `HEAD_SHA`, `PR_URL`, `RELEASE_BRANCH`, `RESUMING_MERGED=1`, call `set_merged_hint`, print what is being resumed, and run `check_merge_commit` so an ancestry, version, parent or "`main` moved" refusal happens before the CI wait.

In `release.sh`: source the part, and after `resolve_version` load `REMOTE_REFS` (move the `git ls-remote` out of `check_release_preconditions` into its own function), then call `resume_merged_release`. On a hit, run only `wait_for_main_ci` and `tag_release`. Running before `resume_release_pr` gives the merged release priority over an open one. Update the header comment.

When CI is red on the merge commit, the message must say it has to be handled manually (put this in the hint for this path).

## Files to Change
- `scripts/release/resume_merged.sh` — new.
- `scripts/release.sh` — source and call it; header.
- `scripts/release/preflight.sh` — split out the `REMOTE_REFS` load.
