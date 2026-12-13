# Skill-writer Plan: Auto-resolve-issue should switch to safe branch

Main plan: [plan.md](plan.md)

## Overview

Add an explicit release to the safe branch (`checkout_safe_branch.sh`, best-effort, never forced) on these exits:

- the merge exit of the shared per-issue pipeline (`process_one_issue.md`), reported as `OUTCOME=merged RELEASED=<true|false>`;
- the declined and failed exits of `auto-resolve-issue`;
- the skip paths of `auto-fix-all`.

## Context

- `auto-fix-all/scripts/github.sh cleanup-branch` checks out the local `main`, runs `reset --hard origin/main` and deletes `issue-<id>`. It stays unchanged.
- `arcanum/_lib/checkout_safe_branch.sh <repo_path>` runs `git fetch -p` and checks out `git.safe_branch` (default `origin/main`, detached HEAD). It prints `BRANCH=<ref>` on success. It exits non-zero without touching anything when tracked files are dirty.
- Existing convention (`auto-new-issue/steps/commit_and_sync.md`, `auto-plan-issue/steps/run.md` "Failed exits"):
  - a top-level run releases on its exits;
  - a refused release is never forced and is stated in the report summary;
  - a nested run never releases.
- `finish_report.sh` output must stay the last thing printed, so a refused release is reported inside `--summary`, never after the report.
- Not exits, so no release: `OUTCOME=pending`, Retry, and Reimplement.

## Steps

- [01 — Release after merge in the per-issue pipeline](skill-writer/01-release-after-merge.md)
- [02 — Release on auto-resolve-issue exits](skill-writer/02-auto-resolve-issue-exits.md)
- [03 — Release on auto-fix-all merges and skips](skill-writer/03-auto-fix-all-skips.md)
- [04 — Document the new releases](skill-writer/04-document-releases.md)

## Notes

- `process_one_issue.md` has three `cleanup-branch` sites followed by `Report OUTCOME=merged`: "If `merged`" (~line 137), the shipit merge path (~line 196), and the `wait_ci_and_merge.sh` merged path (~line 253). The issue text says "four" because it also counted the `OUTCOME=merged` line in the outcome list at the top. Update that list too.
- The release must run **after** `cleanup-branch` (so after `git branch -D issue-<id>`).
- Step 04 touches `docs/agents/architecture/`, which is the architect's scope. The architect may review or take it, but the edit is a two-sentence addition that sits next to the skill changes, so it is kept here.
- No script changes, so no `skill-reviewer` concern about inline bash: each release is one script call.
