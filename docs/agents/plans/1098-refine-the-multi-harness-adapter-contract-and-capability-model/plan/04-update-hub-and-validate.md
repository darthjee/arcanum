# Update the hub and validate

Relies on: [Fold map](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#fold-map) and [Ownership](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#ownership).

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — resolve adapter/capability open points, update the key decisions and fold map, and leave `Status: Drafting` for now.
- `docs/agents/issues/1098-refine-the-multi-harness-adapter-contract-and-capability-model.md` — keep the issue and implementation scope aligned with the hub if validation reveals drift.

Validate that the concrete contract and vocabulary cover every open point owned by this issue, that no implementation-only conformance detail is incorrectly presented as a settled implementation, and that the Fold map continues to route durable decisions to architecture documents.

Do not implement a `harness` specialist, adapter manifest, installer migration, or conformance matrix in this issue; those belong to later implementation work. Keep the issue scope and the hub's `Status: Drafting` consistent until the final enhancement pass closes it to `Ready`.
