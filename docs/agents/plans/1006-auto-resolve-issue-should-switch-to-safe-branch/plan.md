# Plan: Auto-resolve-issue should switch to safe branch

Issue: [1006-auto-resolve-issue-should-switch-to-safe-branch.md](../../issues/1006-auto-resolve-issue-should-switch-to-safe-branch.md)

## Overview

Make every terminal exit of `auto-resolve-issue`, and every merge or skip of the `auto-fix-all` queue, release the working tree to the configured safe branch through an explicit, best-effort `arcanum/_lib/checkout_safe_branch.sh` call. `cleanup-branch` is unchanged (its `reset --hard` is tracked in #1007). The changes are markdown only: the shared per-issue pipeline, both coordinators' `SKILL.md`, and one architecture doc.

See [skill-writer.md](skill-writer.md) for the full plan.
