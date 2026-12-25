# Add the resume part
Create `scripts/release/resume.sh`, meant to be sourced.

- List open PRs with one `gh pr list` (`headRefName,isCrossRepository,url,baseRefName,headRefOid`). Drop cross-repository PRs, and keep those whose branch passes `parse_release_branch`. A failed or malformed query exits `1`.
- No release PR: report "nothing to resume", so the fresh-release path runs unchanged.
- Otherwise require all of the following, and exit `1` on the first that fails:
  - exactly one release PR, for `VERSION`, not `--dry-run`;
  - base is `main`; URL matches `https://github.com/<REPO_SLUG>/pull/<number>`; head matches `SHA_REGEX`;
  - `refs/heads/release/<VERSION>` in `REMOTE_REFS` equals the head, and the commit exists locally (preflight already fetched);
  - `git rev-list --parents -n 1 <head>` shows a single parent equal to `origin/main`;
  - the subject is `Bump version to <VERSION>` and `git show <head>:arcanum.version` is `VERSION`.
- On success set `RELEASE_BRANCH`, `BASE_SHA`, `HEAD_SHA`, `PR_URL` and print that it is resuming, with the URL and head SHA.
- A refusal creates, pushes, merges and closes nothing. It prints the PR URL, the reason and how to finish or abandon by hand (reuse `abandon_hint` from `merge.sh`, setting what it reads). Never touch the local release branch.

## Files to Change
- `scripts/release/resume.sh` — new part.
