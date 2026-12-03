# Skill-writer Plan: Standalone auto-plan-issue and auto-new-issue have no issue-<id> branch to commit to

Main plan: [plan.md](plan.md)

## Overview
Add a branch bootstrap (`checkout_from_main.sh`, with the same `STATUS=conflict` handling `plan-issue`/`discuss-issue` use) to `auto-plan-issue` and `auto-new-issue`, add a release to the safe branch on their top-level exits, and update the architecture docs that list who bootstraps the branch.

## Context
Run standalone from the detached safe branch, both skills currently cannot commit (`push_current_branch` refuses on a detached HEAD since #947), and `auto-plan-issue` cannot even find the issue file, which usually exists only on `issue-<id>`. `auto-fix-issue` Step 1 and `plan-issue` already solve this by running `checkout_from_main.sh` unconditionally. The script is idempotent, so nested callers that already ran it (`auto-resolve-issue/steps/process_one_issue.md`, `discuss-issue` step 8) see a no-op merge.

## Steps

- [01 — Bootstrap the branch in auto-plan-issue](skill-writer/01-auto-plan-issue-bootstrap.md)
- [02 — Bootstrap the branch and release in auto-new-issue](skill-writer/02-auto-new-issue-bootstrap.md)
- [03 — Update architecture docs](skill-writer/03-architecture-docs.md)

## Notes
- No script changes: `checkout_from_main.sh` and `checkout_safe_branch.sh` are reused as cross-skill references, resolved relative to each skill folder (`../auto-fix-all/scripts/checkout_from_main.sh`, `../arcanum/_lib/checkout_safe_branch.sh` from the skill root, matching the existing `../arcanum/_lib/finish_report.sh` convention in these files).
- Conflict-handling prose should be copied from `plan-issue/steps/write_and_confirm.md` step 1 (it already uses `git -C "$REPO_PATH"` and no user interaction).
- Running `skill-reviewer` on the changed step files is recommended: it checks that no new deterministic logic is inlined. Reading `ID` from `resolve_id_and_file.sh`'s output, rather than parsing the skill args in markdown, keeps `auto-new-issue` compliant.
- No migration is needed.
