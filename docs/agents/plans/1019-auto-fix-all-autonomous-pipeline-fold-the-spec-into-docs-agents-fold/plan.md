# Plan: Auto-fix-all autonomous pipeline: fold the spec into docs/agents (fold)

Issue: [1019-auto-fix-all-autonomous-pipeline-fold-the-spec-into-docs-agents-fold.md](../../issues/1019-auto-fix-all-autonomous-pipeline-fold-the-spec-into-docs-agents-fold.md)

## Overview

Fold the spec of #1014 into `docs/agents` following its `## Fold map`, then remove the spec. Documentation only, carried out by the architect in a single PR.

## Context

Every implementation issue (#1027 to #1032) is closed, the hub's `**Folded by:**` reads `#1019` and `spec_fold_check` passes. #1018 is still open and linked as a blocker of #1019; it has to be closed before the "blocked by" gate lets this issue through.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Preflight and write the destinations

Run `arcanum/_lib/spec_fold_check.sh <repo_path> docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md 1019` and stop unless it prints `STATUS=pass`.

Then write, in present tense and describing what the merged code does (`auto-fix-all/steps/`, `auto-enhance-issue/steps/` and `auto-discuss-issue/steps/` are the reference):

- `docs/agents/architecture/auto-fix-all-pipeline.md` (new), from `autonomous-flow.md`. Link to `issue-phase.md` for resume from phase and to `skill-finish.md` for nested runs instead of repeating them.
- `docs/agents/architecture/issue-tags.md`, from `blocker-handling.md`: the `created`, `enqueued` and `needs_input` paragraphs already cover most of the label, queue entry, rewrite-queue skip and migrations, so merge only what is missing. Put the longer material (which stops are flagged, where the question is written, how re-queuing resumes) in its own section, linked from the `needs_input` paragraph. Keep the trusted-input rule. Drop the "Today" column, the testing list and rollout wording. Cite the migration paths that exist at fold time.

End each section that received content with `> Folded from spec \`docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md\` by #1019.` Cross-link the two docs.

Relies on: [specs.md](../../specs/auto-fix-all-autonomous-pipeline/specs.md#fold-map), [autonomous-flow.md](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md), [blocker-handling.md](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md)

### Step 2 — Index, remove the spec and verify

Add the new doc to the table in `docs/agents/architecture.md`. Then remove `docs/agents/specs/auto-fix-all-autonomous-pipeline/` and its row in `docs/agents/specs.md`. Run `arcanum/_lib/spec_fold_check.sh <repo_path> --verify docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md 1019` and check that no relative link into the removed directory remains outside provenance footers, issue files and plan files.

## Files to Change

- `docs/agents/architecture/auto-fix-all-pipeline.md` — new, folded autonomous flow.
- `docs/agents/architecture/issue-tags.md` — folded blocker handling.
- `docs/agents/architecture.md` — index row.
- `docs/agents/specs.md` — remove the spec's row.
- `docs/agents/specs/auto-fix-all-autonomous-pipeline/` — remove.

## Notes

- The links into the spec in this plan and the issue file stop resolving once the spec is removed.
