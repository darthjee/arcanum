# Plan: Auto-fix-all autonomous pipeline: fold the spec into docs/agents (fold)

Issue: [1019-auto-fix-all-autonomous-pipeline-fold-the-spec-into-docs-agents-fold.md](../../issues/1019-auto-fix-all-autonomous-pipeline-fold-the-spec-into-docs-agents-fold.md)

## Overview

Fold the spec of #1014 into `docs/agents` following its `## Fold map`, then remove the spec. Documentation only, carried out by the architect in a single PR.

## Context

The fold runs after every implementation issue (#1027 to #1032) is closed and the hub's `**Folded by:**` reads `#1019` on the base branch.

Spec: [Auto-fix-all autonomous pipeline](../../specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:6b3b27623d8ec11d099885662fa6296f0b04aaaa414933a1a46b581fff46d82a`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Preflight and write the destinations

Run `arcanum/_lib/spec_fold_check.sh <repo_path> docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md 1019` and stop unless it prints `STATUS=pass`.

Then write, in present tense and describing what the merged code does:

- `docs/agents/architecture/auto-fix-all-pipeline.md` (new), from `autonomous-flow.md`.
- `docs/agents/architecture/issue-tags.md`, from `blocker-handling.md`: merge into the existing `needs_input` paragraph, drop the "Today" column, the testing list and rollout wording, and replace stale statements.

End each section that received content with `> Folded from spec \`docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md\` by #1019.` Cross-link the two docs.

Relies on: [specs.md](../../specs/auto-fix-all-autonomous-pipeline/specs.md#fold-map), [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md), [blocker-handling.md](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md)

### Step 2 — Index, remove the spec and verify

Add the new doc to the table in `docs/agents/architecture.md`. Then remove `docs/agents/specs/auto-fix-all-autonomous-pipeline/` and its row in `docs/agents/specs.md`. Run `arcanum/_lib/spec_fold_check.sh <repo_path> --verify docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md 1019` and check that no relative link into the removed directory remains outside the issue and plan files.

## Files to Change

- `docs/agents/architecture/auto-fix-all-pipeline.md` — new, folded autonomous flow.
- `docs/agents/architecture/issue-tags.md` — folded blocker handling.
- `docs/agents/architecture.md` — index row.
- `docs/agents/specs.md` — remove the spec's row.
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/` — remove.

## Notes

- This plan predates the implementation issues. Re-read the merged code at fold time.
- Fixing `**Folded by:**` changes the hub, so the spec revision above will no longer match. Refresh this plan after that fix and before implementing.
- The links into the spec in this plan and the issue file stop resolving once the spec is removed.
