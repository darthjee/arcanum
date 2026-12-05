# Split manifest: mode, coverage, edges

Relies on: [reentrancy.md#recursion-guard](../../../specs/spec-first-split-flow/reentrancy.md#recursion-guard), [reentrancy.md#mode-trigger](../../../specs/spec-first-split-flow/reentrancy.md#mode-trigger).

Extend `SplitManifest` with the optional `mode`, `coverage` and `edges` fields described in [plan.md](../plan.md#split-manifest-docsagentsissuesidsplitjson).

- `_parse` accepts manifests without these fields and defaults them to `null`, `{}` and `[]`. A `mode` other than `null`, `pointer_copy` or `spec_driven` is `MALFORMED`. When `mode` is set, `flow` must be `none`.
- Add `setMode(mode, hub)`, which writes `{flow: 'none', mode, hub, types: {}, coverage: {}, edges: []}`. The hub is validated by `SpecHubPointer.format`. Calling it again with the same mode and hub is a no-op, so resume works.
- `setFlow` (Flow A/B/none from the prompt) clears `mode`.
- `setHub` and `setType` accept `mode === 'spec_driven'` as well as a spec flow. `typeProblem` gains a spec-driven rule: only `implementation` is allowed, with the refusal message in plan.md. Export a constant `SPEC_DRIVEN` and an `isSpecDriven(manifest)` helper.
- `validateSetShape` for spec-driven: at least one draft, all `implementation`.
- Add `setCoverage(unit, entry)` / `clearCoverage(unit)` and `addEdge(blocked, blocker)`. `addEdge` rejects self-edges, duplicates (ignored) and cycles (a DFS over the recorded edges).
- Add an exported `blockedByEdges` counterpart for spec-driven, `specDrivenEdges(manifest, idByDraft)`, which maps the recorded draft edges to new issue ids.

Specs: extend `SplitManifest_spec.js` (or add one if it doesn't exist) with these cases:
- an old manifest loads;
- the mode round-trips;
- `setFlow` clears the mode;
- the spec-driven type refusal for each other type;
- coverage set and clear;
- edge cycle and self-edge rejection.

## Files to Change
- `core/lib/commands/arcanum-split-issue/SplitManifest.js` — the new fields and helpers.
- `core/spec/lib/commands/arcanum-split-issue/SplitManifest_spec.js` — the new cases.
