# Scripter Plan: cleanup-branch should not discard uncommitted tracked changes with reset --hard

Main plan: [plan.md](plan.md)

## Shared contracts

This plan produces the shell side of the `cleanup-branch` contract in [plan.md](plan.md#shared-contracts): release first, then remote delete (tolerated), then local delete (tolerated when absent). It must match the native `BranchCleanup` byte for byte (stdout, stderr, exit code).

## Implementation Steps

### Step 1 — Release to the safe branch instead of reset --hard

In `auto-fix-all/scripts/github_shell.sh`:

- Source `../../arcanum/_lib/safe_branch.sh` next to the other `_lib` sources (with a `# shellcheck source=` directive).
- Rewrite `cmd_cleanup_branch`:
  1. Run `safe_branch_checkout` first. It already exits 1 with the shared message on dirty tracked files, so nothing after it runs. It prints `BRANCH=<safe branch>`.
  2. `git push origin --delete "$branch" 2>/dev/null || true` (unchanged).
  3. `if git show-ref --verify --quiet "refs/heads/${branch}"; then git branch -D "$branch"; fi`.
  4. Remove `git checkout main` and `git reset --hard origin/main`.
- Update the header usage comment (line 10) and the help text in the `*)` branch: "Release to the safe branch (refusing on dirty tracked files), then delete the issue's remote and local branch".

`safe_branch_checkout` operates on the ambient cwd, which `repo_path_enter` has already set at the top of the dispatcher, so no extra `cd` is needed.

## Files to Change

- `auto-fix-all/scripts/github_shell.sh` — source `safe_branch.sh`; new `cmd_cleanup_branch` body; usage/help text.

## CI Checks

- Shellcheck/lint and shell tests: `make shell-test` (CI job: `shell-tests`).
- Parity with native is asserted by the node specs: `make core-test` (CI job: `test`) and `make docker-parity`.

## Notes

- `github_shell_cleanup_branch.sh` (the engine-dispatch wrapper) needs no change.
- Keep the stdout of each step identical to the node plan's contract. In particular, nothing besides `BRANCH=...` and `git branch -D`'s own line may reach stdout.
