# Split manifest class

Add a small class that owns `docs/agents/issues/<id>.split.json`. Only the three new commands use it.

- `read()` returns `{ flow, hub, types }`, or `null` when the file is absent. Malformed JSON throws a clear error.
- `setFlow(flow)` validates against `SPEC_FLOWS`. Changing the flow clears `hub` and `types`.
- `setHub(path)` and `setType(draftBasename, type)` validate the type enum and the flow compatibility.
- `delete()` succeeds when the file is already absent.
- Writes are atomic: write a temporary file, then rename it.
- The type enum is taken from `SpecTypeLabels.TYPES` (#965): `generation`, `enhancement`, `implementation_split`, `implementation`, `fold`. Do not redeclare it. The per-flow ordering rules are exported, so that `check` and `spec-flow-link` share one definition.

Unit spec: read when absent, read when malformed, a write round-trip, a flow change resetting the hub and types, enum rejection, and an idempotent delete.

## Files to Change

- `core/lib/commands/arcanum-split-issue/SplitManifest.js` — new class.
- `core/spec/lib/commands/arcanum-split-issue/SplitManifest_spec.js` — new spec.
