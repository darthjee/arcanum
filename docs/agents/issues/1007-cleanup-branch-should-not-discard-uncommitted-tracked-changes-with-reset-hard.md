# Issue: cleanup-branch should not discard uncommitted tracked changes with reset --hard

## Description

`auto-fix-all/scripts/github_shell.sh`'s `cmd_cleanup_branch` (engine-dispatched as `auto-fix-all-github-cleanup-branch`, natively `core/lib/utils/git/BranchCleanup.js`) runs `git checkout main` followed by `git reset --hard origin/main` before deleting `issue-<id>`. The `reset --hard` silently discards uncommitted changes to tracked files, unlike `safe_branch_checkout`, which refuses to move a dirty working tree.

Spun off from #1006, which deliberately left `cleanup-branch` untouched.

## Problem

- Uncommitted tracked changes present when `cleanup-branch` runs (after a merge, or on the closed-PR Reimplement path) are lost without warning.
- There is no `git fetch` before the reset, so local `main` is reset to a possibly stale `origin/main`.
- The checkout/reset of local `main` is wasted work: every merged path releases to the safe branch right afterward, and new `issue-<id>` branches are created from `origin/main`, not local `main` (`checkout_from_main_shell.sh` only falls back to local `main` when `origin/main` doesn't exist).

## Expected Behavior

- `cleanup-branch` never discards uncommitted tracked changes. On a dirty tracked-file tree (staged or unstaged) it exits non-zero with the shared safe-branch error message **before** any destructive step, so the remote and local `issue-<id>` branches both stay intact.
- On a clean tree it ends detached on the configured safe branch (default `origin/main`), with `issue-<id>` deleted remotely and locally.
- Local `main` is no longer touched at all (no reset, no fast-forward).
- Shell and native implementations stay byte-identical in stdout, stderr and exit code (parity contract).

## Solution

Replace the `git checkout main` + `git reset --hard origin/main` pair with the existing safe-branch release (`safe_branch_checkout` in `arcanum/_lib/safe_branch.sh`, natively `core/lib/commands/shared/SafeBranch.js#checkout`). New `cleanup-branch` sequence:

1. **Release first:** run the safe-branch checkout. It refuses on a dirty tracked-file tree (staged or unstaged; exit 1, nothing discarded), then does `git fetch -p` and checks out the configured safe branch (default `origin/main`, detached HEAD).
2. Delete the remote `issue-<id>` branch (still tolerant of failure: `|| true`).
3. Delete the local `issue-<id>` branch, tolerating its absence.

Local `main` is no longer touched at all (no reset, no fast-forward).

### Why this option

- **Refuse-and-reset:** still resets local `main` with `--hard`, keeps `cleanup-branch` and the release as two separate steps, and still has no `fetch` before the reset (stale `origin/main`).
- **Fast-forward local `main` without `--hard`:** carries the dirty changes over onto `main` instead of protecting them. It can fail on a diverged `main`, and it still leaves the tree on a branch that the "Release after merge" step moves off right away.
- **Nothing reads local `main` anymore:** new `issue-<id>` branches are created from `origin/main` (`checkout_from_main_shell.sh` falls back to local `main` only when `origin/main` doesn't exist), and existing branches merge `origin/main`. Every merged path already ends on the safe branch right after cleanup. Reusing the safe-branch release removes duplicated logic and gets the dirty check, the fetch and the prune for free.
- **Order matters:** the dirty check runs before any destructive step, so a refusal keeps both the remote and the local `issue-<id>` branch intact.

### Scope

In scope:

- Shell: `cmd_cleanup_branch` in `auto-fix-all/scripts/github_shell.sh` sources `arcanum/_lib/safe_branch.sh` and calls `safe_branch_checkout`. Also update the usage/help line.
- Native: `core/lib/utils/git/BranchCleanup.js` composes `SafeBranch` (injectable dep) instead of running `checkout main`/`reset --hard`. Update its doc comment and the `AutoFixAllGithub.js` facade's doc comment if needed.
- Specs under `core/spec/` (see Testing strategy).
- Callers: `auto-resolve-issue/steps/process_one_issue.md`, `auto-resolve-issue/SKILL.md`, `auto-fix-all/SKILL.md` (see Caller handling).
- Docs: `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md` (drop the "still checks out and resets the local `main` … (see #1007)" clause and describe the new behavior).

Out of scope:

- Stashing or auto-committing dirty changes. A refusal is reported, never forced (same rule as every other release).
- Any other `reset --hard` in the codebase.
- Changing `safe_branch_checkout`/`SafeBranch` themselves.

### Edge cases

- **Dirty tracked files (staged or unstaged):** exit 1 with the shared safe-branch error message. Remote and local `issue-<id>` both stay intact.
- **Untracked files:** don't block, same as the safe branch. If one would be overwritten by the checkout, `git checkout` fails non-zero before anything is deleted.
- **Remote branch already gone** (e.g. GitHub auto-delete after merge): tolerated. The stale `origin/issue-<id>` tracking ref is pruned by the release's `git fetch -p`, so the reimplement path's `checkout_from_main` can't resurrect the rejected branch from a stale ref.
- **Local `issue-<id>` absent:** tolerated (delete only if `refs/heads/issue-<id>` exists).
- **`fetch -p` fails (offline):** non-zero exit before any deletion.
- **Non-default `git.safe_branch`:** works unchanged; the branch is only used as a parking place.

### Backward compatibility

- **New exit:** non-zero on a dirty tracked-file tree. Previously the changes were silently discarded.
- **Final state:** detached HEAD on the safe branch instead of local `main`. No caller depends on being on `main` afterward: merged paths released to the safe branch right after anyway, and the reimplement path's `checkout_from_main` works from any HEAD.
- **Stdout changes:** `Your branch is up to date…` and `HEAD is now at …` go away. The output becomes the `BRANCH=<safe branch>` line from the release plus `Deleted branch issue-<id> (was <sha>).` when the local branch existed. No caller parses `cleanup-branch` stdout. Shell and native must stay byte-identical (parity contract).
- **No migration:** no config shape or per-repo file changes.

### Caller handling

- **Merged paths** (`process_one_issue.md`, 3 sites): `cleanup-branch` now does the release itself, so remove the separate `checkout_safe_branch.sh` call in "Release after merge" and derive `RELEASED` from `cleanup-branch`'s exit code: 0 → `RELEASED=true`, non-zero → `RELEASED=false`. Don't retry, stash, discard or `checkout -f`. The outcome stays `merged` (the PR is already merged; a leftover local `issue-<id>` is harmless).
- **Closed-PR Reimplement path** (`auto-resolve-issue/SKILL.md`, `auto-fix-all/SKILL.md`): on non-zero, do **not** go back to the pipeline, because the branch bootstrap would reuse the rejected `issue-<id>` branch.
  - `auto-resolve-issue`: end with the `failed` closing report (summary names the dirty working tree).
  - `auto-fix-all`: stop the loop without popping the id, and report the dirty tree to the user. A dirty tree would affect every later issue too, so skipping ahead isn't safe.

### Testing strategy

- `core/spec/lib/utils/git/BranchCleanup_spec.js`: the call order (release → remote delete → local delete); a dirty refusal makes no `push --delete`/`branch -D` calls; missing local branch is tolerated; remote-delete failure is tolerated.
- `core/spec/bin/autoFixAllGithubParity/cleanup_branch_spec.js`:
  - Clean case: updated predicted stdout, and both repos end detached on the safe branch with `issue-9` gone locally and remotely.
  - New dirty case: shell and native exit with the same non-zero code and the same stderr; the tracked change is preserved; `issue-9` still exists locally and remotely.
- `core/spec/docker/gitRemote_spec.js` / `autoFixAllGithub_spec.js`: adjust any expectations about ending on `main`.
- Skill `.md` changes go through `skill-reviewer`.

## Benefits

- No silent loss of uncommitted work in the autonomous pipelines.
- `cleanup-branch` reuses the safe-branch release instead of duplicating checkout logic, and gets the dirty check, a fresh fetch and stale-ref pruning for free.
- Merged paths need one script call instead of two.
