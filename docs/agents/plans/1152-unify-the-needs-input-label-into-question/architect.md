# architect Plan: Unify the "Needs Input" label into "Question"

Main plan: [plan.md](plan.md)

## Shared contracts

See [plan.md](plan.md#shared-contracts).

## Implementation Steps

### Step 1 — Docs
Update the label name and behaviour. In `issue-tags.md` merge the `question` and `needs_input` rows and paragraphs, and mention the migration and that label sync ignores a leftover `Needs Input` entry.

## Files to Change
- `README.md`
- `docs/guides/arcanum-repo-config.md`
- `docs/agents/architecture/issue-tags.md`, `issue-phase.md`, `auto-fix-all-pipeline.md` (where they name the label)
- `docs/agents/tag-mutations.md`
