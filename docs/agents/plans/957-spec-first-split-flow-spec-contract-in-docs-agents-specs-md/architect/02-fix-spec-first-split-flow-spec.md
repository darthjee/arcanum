# Fix the spec-first-split-flow spec

Four small, targeted edits to the spec under `docs/agents/specs/spec-first-split-flow/`. No other hub is edited.

1. **`fold.md`**, the Status row of the preflight table (`## Preflight: spec_fold_check`): change "The hub's `Status` is not `Ready`." to refuse only on `Drafting` (e.g. "The hub's `Status` is `Drafting`."). `Ready` and `Implementing` both pass, so Flow A specs (which reach `Implementing`) can fold.
2. **`testing.md`**, the matching edge-case row ("The hub's `Status` is not `Ready` | Refused ..."): reword to the `Drafting` rule, keeping its links and test column. Consider adding a row noting that `Implementing` passes, if it fits the table.
3. **`specs.md` (the hub)**, `## Fold map`: add a row covering `## Key decisions`, mapped to `drop` with a reason, e.g. `| hub: Key decisions | `drop` (each part has its own row; the link list only serves navigation) |`. After the edit every hub `##` section except `## Parts` and `## Fold map` (Goal, Scope, Key decisions, Open points) has a row.
4. **`migration.md`**, the "Repositories that already have `docs/agents/specs.md`" bullet: replace "It appends the lifecycle sections without rewriting the rest" with: the migration inserts the `## Pipeline specs` block before `## Active specs` (or appends it when that heading is missing); the `^## Pipeline specs$` heading is the marker that makes it a no-op; and it likely also has to insert the directory-form hub lines (the `<topic>/specs.md` bullet, file-layout line and "The hub is either ..." sentence), which older copies lack.

Do not change the hub's `Status` (stays `Ready`) or the index row.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/fold.md` — preflight Status row refuses only on `Drafting`.
- `docs/agents/specs/spec-first-split-flow/testing.md` — matching edge-case row.
- `docs/agents/specs/spec-first-split-flow/specs.md` — `hub: Key decisions` → `drop` row in `## Fold map`.
- `docs/agents/specs/spec-first-split-flow/migration.md` — follow-up migration bullet.
