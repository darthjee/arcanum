# Fold the lifecycle into flow.md and specs.md

**`docs/agents/flow.md`.** Add a `## Spec lifecycle and flows` section, folded from `flows.md`:

- The spec lifecycle.
- Flows A, B and C, with the issue set each one creates.
- Where the split's flow question lives. Link to `architecture/spec-pipeline.md#the-splits-flow-question` instead of restating it.

`flows.md`'s "Pipeline-spec status" duplicates the `### Status` section that `docs/agents/specs.md` already has. Link to that section rather than duplicating it. End the section with the provenance footer.

**`docs/agents/specs.md`.** The "Pipeline specs" section, which came from #957, already holds the hub fields, the fold map, the lifecycle and the status. Fold in only what `fold.md` adds about the end of the lifecycle:

- The fold issue writes the destinations and footers first, then removes the spec files and the index row.
- A pipeline spec can be folded from `Ready` or `Implementing`.
- Link to `architecture/spec-pipeline.md#fold` for the procedure.

Rewrite any link in `specs.md` that points into `specs/spec-first-split-flow/` so that it points at `spec-pipeline.md`. Do not touch the `Active specs` row yet: step 05 removes it. End the section that received content with the provenance footer.

## Files to Change
- `docs/agents/flow.md`: a new `## Spec lifecycle and flows` section, with a footer.
- `docs/agents/specs.md`: "Pipeline specs" gains the end-of-lifecycle content, with a footer.
