# Plan: Standalone auto-plan-issue and auto-new-issue have no issue-<id> branch to commit to

Issue: [949-standalone-auto-plan-issue-and-auto-new-issue-have-no-issue-id-branch-to-commit-to.md](../../issues/949-standalone-auto-plan-issue-and-auto-new-issue-have-no-issue-id-branch-to-commit-to.md)

## Overview
`auto-plan-issue` and `auto-new-issue` will check out `issue-<id>` themselves with `auto-fix-all/scripts/checkout_from_main.sh` (always, whether nested or not, as `auto-fix-issue` does). They will then commit on that branch, and on top-level runs release to the safe branch when they finish. This is a skill-doc-only change: no script changes.

See [skill-writer.md](skill-writer.md) for the full plan.
