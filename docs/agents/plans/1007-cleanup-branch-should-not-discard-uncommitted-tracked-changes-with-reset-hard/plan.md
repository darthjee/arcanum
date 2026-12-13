# Plan: cleanup-branch should not discard uncommitted tracked changes with reset --hard

Issue: [1007-cleanup-branch-should-not-discard-uncommitted-tracked-changes-with-reset-hard.md](../../issues/1007-cleanup-branch-should-not-discard-uncommitted-tracked-changes-with-reset-hard.md)

## Overview

`cleanup-branch` (shell `cmd_cleanup_branch` and native `BranchCleanup#cleanupBranch`) stops running `git checkout main` + `git reset --hard origin/main`. It first releases to the safe branch through the existing `safe_branch_checkout` / `SafeBranch#checkout` (dirty-tree refusal, `git fetch -p`, detached checkout of the configured safe branch). Only then does it delete the remote `issue-<id>` (failure tolerated) and the local `issue-<id>` (tolerated when absent). The callers fold the separate post-merge release into it and stop the Reimplement path on a refusal.

The architect also updates `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`: drop the "`cleanup-branch` itself still checks out and resets the local `main` before that release (see #1007)" clause, and say that `cleanup-branch` now releases to the safe branch itself (refusing on dirty tracked files) and that "Release after merge" reads `RELEASED` from its exit code.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

`cleanup-branch <repo_path> <id>` (shell `github_shell.sh cleanup-branch`, native `auto-fix-all-github-cleanup-branch`). Both must be byte-identical in stdout, stderr and exit code.

Order of operations (strict):

1. Safe-branch release: dirty check (`git diff --quiet --exit-code` and `git diff --cached --quiet --exit-code`), `git fetch -p`, `git checkout <safe branch>`.
2. `git push origin --delete issue-<id>`: failure tolerated, stderr suppressed.
3. If `refs/heads/issue-<id>` exists: `git branch -D issue-<id>`; otherwise skip silently.

Outputs:

| Case | Exit | stdout | stderr |
|---|---|---|---|
| Clean tree, local branch present | `0` | `BRANCH=<safe branch>\n` then `Deleted branch issue-<id> (was <sha>).\n` | git's own checkout chatter (not part of the parity assertion beyond what the existing specs check) |
| Clean tree, local branch absent | `0` | `BRANCH=<safe branch>\n` | — |
| Dirty tracked files (staged or unstaged) | `1` | empty | the shared safe-branch message: `Error: working tree has uncommitted changes to tracked files — refusing to switch to the safe branch (would risk losing your work). Commit or discard your changes first.` |
| `fetch -p` or checkout fails | non-zero | — | git's error |

On any non-zero exit, nothing has been deleted (neither remote nor local `issue-<id>`), and local `main` is never touched in any case. On success the working tree ends detached on the safe branch (default `origin/main`).

Callers never parse `cleanup-branch` stdout; they branch only on its exit code.
