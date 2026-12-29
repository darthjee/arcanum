# Define the adapter contract

Relies on: [Key Decisions](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#key-decisions) and [Open Points](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#open-points).

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — add a concrete versioned adapter-manifest contract and checked-in layout.

Define `adapters/<harness>/adapter.json` as checked-in source data. Specify schema version, harness and adapter versions, supported/conformance harness version, discovery paths, and capability entries. Require a shared schema to validate manifests and specify the behavior for missing, malformed, unknown-schema, and future-field data. Keep adapters thin around canonical skill and script sources; do not permit runtime markdown rewrites or per-harness skill copies.
