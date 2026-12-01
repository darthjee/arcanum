# Architect Plan: Spec-first split flow: spec contract in docs/agents/specs.md

Main plan: [plan.md](plan.md)

## Shared contracts

architect produces the final `docs/agents/specs.md`. Its contract prefix (everything up to and including the `## Active specs` table separator row `| --- | --- | --- |`) is what skill-writer copies byte for byte into the template, and what node's spec compares. It must contain `## Pipeline specs` exactly once, immediately before `## Active specs`, with `### Hub fields`, `### Fold map`, `### Lifecycle`, `### Status` in that order. Do not edit `## Writing specs`, `## File layout`, the general `## Lifecycle`, or the table rows.

## Steps

- [01 — Write the `## Pipeline specs` contract](architect/01-pipeline-specs-contract.md)
- [02 — Fix the spec-first-split-flow spec](architect/02-fix-spec-first-split-flow-spec.md)
- [03 — Update the folder-structure row](architect/03-folder-structure-row.md)

## Notes
- architect is the repo's coordinator and is normally excluded from the agent split, but `docs/agents/` is its exclusive scope and no specialist owns these files, so it gets its own plan file here.
- `docs/agents/architecture/spec-pipeline.md` now exists as a placeholder (added by #940), but it is arcanum's own doc and never reaches consumer repositories. The contract must stay self-contained and must not link to it, as the issue requires.
- The contract prose is checked in review against `flows.md#spec-lifecycle`, `flows.md#pipeline-spec-status` and `fold.md`; the spec wins on technical detail, the issue on scope.
- Out of scope: the pointer line, resolver, push guard, dialogue, ordering, reentrancy, fold mechanics (step order, `spec_fold_check` checks, provenance footer), the three flows, any code, config keys, and the per-repo migration.
