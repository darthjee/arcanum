# Issue: Auto-fix-all autonomous pipeline: fold the spec into docs/agents (fold)

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids.

This is the fold issue for the spec of #1014. It moves the spec's durable content into `docs/agents` and removes the spec. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## Problem

The spec is a temporary pipeline artifact: its durable content has to move into `docs/agents` once implementation is done.

### Prerequisites

`spec_fold_check` currently refuses with two failures:

- `open-pointers`: the implementation issues #1027, #1028, #1029, #1030, #1031 and #1032 are still open. They must all be closed first. They should also be linked as blockers of this issue, which today is blocked only by #1018.
- `fold-issue`: the hub's `**Folded by:**` holds the phrase "the sub-issue of #1014 that carries the fold type label" instead of a bare issue number. It must read `#1019`. The preflight reads the hub from the base branch, so this fix has to be merged in its own reviewed change before the fold starts; the fold PR cannot fix it for itself.

The same change should set the hub's `Status` and its `docs/agents/specs.md` row to `Implementing` (the row still says `Drafting`, the hub says `Ready`).

### Dependencies

Blocked by the implementation-split sub-issue of #1014 (and, once split, by every implementation issue it creates).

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

Out of scope: any code, skill or script change, and any fix to behaviour that differs from the spec.

### Edge cases

- Interrupted fold: a re-run reads the spec from the base branch and adds no duplicate content or footer.
- A new open issue pointing at the hub makes the preflight refuse; close or repoint it before folding.

## Solution

### What to do

Follow the fold step order in `docs/agents/architecture/spec-pipeline.md#fold`:

1. Run the `spec_fold_check` preflight (#946) before editing anything. Do not proceed while it refuses.
2. Write each destination named in the hub's `## Fold map`, with its provenance footer `> Folded from spec \`<hub path>\` by #<this issue>.`. Fold the final state, in present tense, never pasted verbatim. Create a map destination that does not exist yet.
3. Remove the spec files (or the topic directory) and the hub's row from `docs/agents/specs.md`, last.

Never rewrite historical issues. A re-run with the same map changes nothing and never duplicates folded content or a footer.

### Folding rules for this spec

- Describe what the merged code does. Where it differs from the spec (for example resume from phase, which depends on the issue-entity work), the code wins, and unimplemented behaviour is not described as present.
- `docs/agents/architecture/issue-tags.md` already has a `needs_input` paragraph from #1026. Merge into it instead of repeating it, and replace statements that are no longer true (such as "Nothing applies or removes it yet").
- Cite migrations by their path at fold time, following `docs/agents/architecture/per-repo-migrations.md`.
- Drop the "Today" column of the stops table, the testing list and other rollout wording.

### Testing

Documentation only, so no new tests. Verification is the preflight, `spec_fold_check --verify` on the PR, and a check that no relative link into the removed spec directory remains (provenance footers and the historical issues keep the literal path).

### Compatibility, security and migration

No runtime behaviour changes, so there is no compatibility, performance or security impact and no new migration. No new script-driven interaction and no new root folder.

### Autonomous decisions

- Fold map: keep it as declared, because the fold only carries the map out, even though parts of blocker handling are broader than issue tags.
- `Folded by` fix: a separate prerequisite change, because the preflight reads the base branch.
- Architecture index row: added, following the existing convention that every architecture doc is listed (assumption).
- Spec versus code differences: the code wins, as `docs/agents/architecture/spec-pipeline.md#fold` states.

### Follow-ups

- The generation issue template of `arcanum-split-issue` tells the author to write a phrase in `**Folded by:**`, which contradicts `docs/agents/specs.md` (bare `#N`). That is also why the implementation split could not link this issue as blocked by the implementation issues. Worth its own issue.
