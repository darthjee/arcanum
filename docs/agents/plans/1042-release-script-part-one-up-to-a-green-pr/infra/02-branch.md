# Entry point, preflight and release branch

- `release.sh`: resolves `REPO_ROOT` from its own location, sources every part before any checkout, and ends with `{ main "$@"; exit; }`. Executable.
- `preflight.sh`:
  - `run_preflight`: clean tree (`git status --porcelain --untracked-files=all`), tools (`git gh jq find grep sed awk tac mktemp`), `gh auth status`, `git fetch --prune origin`.
  - `resolve_version`: current version from `git show origin/main:arcanum.version`; computes `VERSION` from `BUMP_KIND` or takes `VERSION_ARG`.
  - `check_release_preconditions`: current version tagged on the remote (`git ls-remote --tags origin`); commits exist between that tag and `origin/main`; `VERSION` strictly greater (compare numerically); target tag absent; no local or `origin` `release/<VERSION>`; no open same-repository release PR (`gh pr list --state open --json headRefName,isCrossRepository,url`, matched with `parse_release_branch`). A failed query stops with exit `1`. Split these into their own part if the file passes the size limit.
- `branch.sh`: records `START_REF` (branch name, or SHA when detached), `git switch -c release/<VERSION> --no-track origin/main`, runs `scripts/bump-version.sh <VERSION>` (failure: exit `1`), stops if nothing changed, `git add -A`, commits `Bump version to <VERSION>`, sets `HEAD_SHA`, and unless `--dry-run` runs `git push -u origin release/<VERSION>`. Then returns to `START_REF`. On a dry run prints how to view and delete the branch.
- A failure before the push leaves the tree as it is and prints the current branch.

Tests (`scripts/test_release_preflight.sh`): fixture with a local bare repository as `origin`, a stubbed `bump-version.sh` committed on `main`, a stubbed `gh` on `PATH` that logs calls, and a repository-local git identity. Cover each precondition (repository unchanged), dry run (local commit, no push, no PR, back on the starting ref), a failing bump, a bump with no changes, and the `--patch` / `--minor` / `--major` computation.

## Files to Change
- `scripts/release.sh` — new
- `scripts/release/preflight.sh` — new
- `scripts/release/branch.sh` — new
- `scripts/test_release_preflight.sh` — new
