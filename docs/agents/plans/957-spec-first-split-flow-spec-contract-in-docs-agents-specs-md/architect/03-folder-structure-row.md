# Update the folder-structure row

Rewrite the `docs/agents/specs/` row of the table in `docs/agents/folder-structure.md`. It currently says specs are "not tied to a single issue" and mentions only the `<topic>.md` + `<topic>/` layout. The new row should:

- describe the hub as either `<topic>.md` or the directory form `<topic>/specs.md`, with parts beside it under `<topic>/`;
- distinguish standalone specs (e.g. `shell-engine-removal.md`) from pipeline specs, which carry an `Origin` hub field, follow the issue pipeline and are folded into `docs/agents` and removed at the end;
- link to [`docs/agents/specs.md`](specs.md) for the rules, and keep the mention that every spec is listed there.

This file is arcanum's own doc and is not shipped to consumers.

## Files to Change
- `docs/agents/folder-structure.md` — `docs/agents/specs/` row.
