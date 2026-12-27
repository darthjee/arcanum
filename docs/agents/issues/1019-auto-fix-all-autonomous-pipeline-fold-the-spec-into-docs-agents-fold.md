# Issue: Auto-fix-all autonomous pipeline: fold the spec into docs/agents (fold)

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids.

This is the fold issue for the spec of #1014. It moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## Problem

The spec is a temporary pipeline artifact: its durable content has to move into `docs/agents` once implementation is done.

### Prerequisites

The earlier preflight failures are resolved: the implementation issues #1027, #1028, #1029, #1030, #1031 and #1032 are closed, the hub's `**Folded by:**` reads `#1019`, and the hub and its `docs/agents/specs.md` row are `Implementing`. `spec_fold_check` returns `STATUS=pass`.

### Dependencies

This issue is linked as blocked by #1018 (the implementation split), which is still open although every implementation issue it created is closed. #1018 has to be closed before this issue passes the "blocked by" gate.

## Expected Behavior

### Acceptance criteria

- `spec_fold_check` passes before the edits, and `spec_fold_check --verify` passes on the PR.
- Every destination in the `## Fold map` carries its provenance footer.
- No spec file and no `docs/agents/specs.md` row for the hub remain.

### Scope

In scope:

- Fold the two spec parts into the destinations the `## Fold map` names, keeping the map as declared.
- Add a row for the new `docs/agents/architecture/auto-fix-all-pipeline.md` to the table in `docs/agents/architecture.md`.
- Cross-link the new doc and `docs/agents/architecture/issue-tags.md` in place of the links between the two spec parts.
- Link to existing docs instead of repeating them: the resume-from-phase table lives in `docs/agents/architecture/issue-phase.md`, and nested-run behaviour in `docs/agents/architecture/skill-finish.md`.

Out of scope: any code, skill or script change, and any fix to behaviour that differs from the spec.

### Edge cases

- Interrupted fold: a re-run reads the spec from the base branch and adds no duplicate content or footer.
- A new open issue pointing at the hub makes the preflight refuse; close or repoint it before folding.
- A release before the fold renumbers the pending migrations out of `arcanum/migrations/repos/next/`; cite the paths that exist at fold time.
- The plan's `Spec:` line needs a repo-relative link target: a plan-relative one fails the spec preflight (#1072).

## Solution

### What to do

Follow the fold step order in `docs/agents/architecture/spec-pipeline.md#fold`:

1. Run the `spec_fold_check` preflight (#946) before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer `> Folded from spec \`<hub path>\` by #<this issue>.`. Fold the final state, in present tense, never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`, last.

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

### Folding rules for this spec

- Describe what the merged code does. Where it differs from the spec, the code wins, and unimplemented behaviour is not described as present. The merged skills (`auto-fix-all/steps/`, `auto-enhance-issue/steps/`, `auto-discuss-issue/steps/`) are the reference.
- `docs/agents/architecture/issue-tags.md` already covers most of the label, queue entry, rewrite-queue skip and migrations (the `created`, `enqueued` and `needs_input` paragraphs). Do not repeat them: merge only what is missing. Longer material (which stops are flagged, where the question is written, how re-queuing resumes) goes in its own section there, linked from the `needs_input` paragraph, with the provenance footer at its end.
- Keep the trusted-input rule (only the owner and collaborators state requirements or answer questions): it is a security behaviour other skills rely on.
- Cite migrations by their path at fold time, following `docs/agents/architecture/per-repo-migrations.md`.
- Drop the "Today" column of the stops table, the testing list and other rollout wording.

### Testing

Documentation only, so no new tests. Verification is the preflight, `spec_fold_check --verify` on the PR, and a check that no relative link into the removed spec directory remains (provenance footers, historical issues and plans keep the literal path).

### Compatibility, security and migration

No runtime behaviour changes, so there is no compatibility, performance or security impact and no new migration. No new script-driven interaction and no new root folder.

### Autonomous decisions

- Fold map: keep it as declared, because the fold only carries the map out, even though parts of blocker handling are broader than issue tags.
- Blocker handling in `issue-tags.md`: merge short facts into the existing paragraphs and add one section for the rest, so nothing is said twice.
- Resume from phase: link to `issue-phase.md`, which already holds the same table.
- Architecture index row: added, following the existing convention that every architecture doc is listed (assumption).
- Spec versus code differences: the code wins, as `docs/agents/architecture/spec-pipeline.md#fold` states.
- New root folder and script-driven interaction: not applicable.
