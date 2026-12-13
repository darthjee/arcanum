# Issue: Auto-resolve-issue should switch to safe branch

## Description

When `auto-resolve-issue` finishes, the working tree is left wherever the pipeline last moved it. After a merge, `cleanup-branch` leaves it on an attached local `main`, which is hardcoded and ignores `git.safe_branch`. After a stop or a failure, it stays on `issue-<id>`. The other autonomous skills (`auto-new-issue`, `auto-plan-issue`) already follow a convention: a top-level run that bootstrapped `issue-<id>` releases the working tree on its exits to the configured safe branch (`checkout_safe_branch.sh`, default `origin/main`, detached HEAD). `auto-resolve-issue`, and the `auto-fix-all` queue that shares its per-issue pipeline, should do the same.

## Problem

`auto-fix-all/scripts/github_shell.sh` (`cmd_cleanup_branch`) deletes the issue branch by running `git checkout main`, `git reset --hard origin/main` and `git branch -D "issue-<id>"`. It is hardcoded to the local `main` and never reads `git.safe_branch`, and its `reset --hard` discards uncommitted tracked changes. By contrast, `arcanum/_lib/safe_branch.sh`'s `safe_branch_checkout` refuses to move (exit 1, no stash, no discard) when tracked files are dirty; otherwise it runs `git fetch -p` and `git checkout "$(safe_branch_get)"`, which lands on a detached HEAD. `safe_branch_get` reads `git.safe_branch` through `config_chain_read`, today from the `local` tier only (`.claude/state/arcanum-config.json`).

The non-success exits (Stop after `closed` / `blocked` / `ci-stuck`, and `spec-blocked`) do not move the working tree at all, so `issue-<id>` stays checked out. Other agents sharing the same `.git` then find the branch already in use.

## Expected Behavior

- **Success (`OUTCOME=merged`)**: after `cleanup-branch`, the working tree is released to the safe branch. This covers both `auto-resolve-issue` and the `auto-fix-all` queue.
- **Non-success exits of `auto-resolve-issue`** (`declined`: Stop after `closed` / `blocked` / `ci-stuck`; `failed`: `spec-blocked`): the working tree is released before the closing report. The PR stays open, and the user can still `git checkout issue-<id>` to follow up by hand.
- **`auto-fix-all` skips** (Skip after `closed` / `blocked` / `ci-stuck`, and the `spec-blocked` pop): the working tree is released before `queue.sh pop`, so a queue that then waits on an empty queue sits on the safe branch.
- **Not exits, so no release**: `OUTCOME=pending` (reschedules through `ScheduleWakeup` and prints no report), Retry (resumes on `issue-<id>`) and Reimplement (`cleanup-branch` followed by a fresh bootstrap).

### Edge cases

- On merged, the release runs **after** `git branch -D "issue-<id>"`.
- A dirty tracked-file working tree is never forced: no stash, no discard, no `checkout -f`. A refused release is not a failure.
- A refused release is stated inside the `--summary` passed to `finish_report.sh`, never as a line after the report, so the report stays the last thing printed. `auto-fix-all` notes it for that id in its Step 4 summary.
- A nested run never releases (the caller owns the branch). `process_one_issue.md` runs `auto-new-issue`, `auto-plan-issue` and `auto-fix-issue` with `NESTED=true`, so the release belongs to the outer pipeline.

## Solution

Leave `cleanup-branch` unchanged. Release explicitly with `arcanum/_lib/checkout_safe_branch.sh` in the skill markdown, following the existing `auto-new-issue` / `auto-plan-issue` convention. The `reset --hard` in `cleanup-branch` is tracked separately in #1007.

### Changes

- **`auto-resolve-issue/steps/process_one_issue.md`**: add one shared "Release after merge" subsection that runs `checkout_safe_branch.sh` (best-effort, never forced). Reference it from each of the four `cleanup-branch` sites that precede `Report OUTCOME=merged`, rather than copying it four times. The outcome becomes `OUTCOME=merged RELEASED=<true|false>`.
- **`auto-resolve-issue/SKILL.md`**:
  - Step 4: add `RELEASED=<b>` to the `OUTCOME=merged` form in the architect prompt.
  - Step 5 merged: when `RELEASED=false`, append "working tree release refused (uncommitted tracked changes)" to the success summary.
  - Step 6: on every non-success exit (declined, failed), run `checkout_safe_branch.sh` before `finish_report.sh`, and state a refused release in the summary.
- **`auto-fix-all/SKILL.md`**:
  - Step 2: add `RELEASED=<b>` to the `OUTCOME=merged` form in the architect prompt.
  - Step 3: on the three Skip branches and the `spec-blocked` pop, run `checkout_safe_branch.sh` before `queue.sh pop`.
  - Step 4 summary: note a refused release for the affected id.
- **`docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`**: add `auto-resolve-issue` and `auto-fix-all` to the paragraph listing which skills release on their exits.

### Options considered

- **A: change `cleanup-branch` itself** to call `safe_branch_checkout`. Rejected because `cleanup-branch` is a shared, engine-dispatched subcommand (shell, native `core/lib/` and `core/spec/` parity) whose documented "switch back to main" contract would break. It also stops fast-forwarding the local `main`, and on the reimplement path the park would be undone immediately.
- **B: explicit release on the exits** (chosen). It is small, matches the repo convention, needs no engine parity work, and leaves the reimplement path untouched.
- **C: both.** Rejected as the largest diff, with two mechanisms that could diverge.

### Backward compatibility

- The end state changes from an attached local `main` to a detached HEAD on the safe branch. This is intended and matches `auto-plan-issue`.
- The local `main` stays fresh, because `cleanup-branch` still resets it to `origin/main` before the release.
- `checkout_from_main.sh` already bootstraps from a detached HEAD.
- Coordinators parsing `OUTCOME=merged` must accept the trailing `RELEASED=<b>`.

### Testing strategy

Only markdown changes, no new script. The PR is reviewed by `skill-reviewer`. Manual checks:

1. A `/loop /auto-resolve-issue <id>` that merges ends on a detached HEAD at the safe branch, with `issue-<id>` deleted.
2. A run that hits Stop ends on the safe branch with the PR still open.
3. With a dirty tracked file, the release is refused, the summary says so, and nothing is discarded.
4. An `auto-fix-all` queue of two issues moves from the safe branch into the second issue's bootstrap without error.

### Other concerns

- Performance: one extra `git fetch -p` plus a checkout per terminal exit.
- Security: no impact (no force, no stash, no discard).
- Migration: none; `git.safe_branch` and `checkout_safe_branch.sh` already exist.
- Script-driven interaction: none; no new prompt, one best-effort script call per site.
- New root-level folder: none.

## Benefits

- Every autonomous skill leaves the working tree in the same known-safe state on exit, freeing `issue-<id>` for other agents that share the same `.git`.
- `git.safe_branch` is respected by `auto-resolve-issue` and `auto-fix-all`.
- Uncommitted work is never discarded by the new release.
