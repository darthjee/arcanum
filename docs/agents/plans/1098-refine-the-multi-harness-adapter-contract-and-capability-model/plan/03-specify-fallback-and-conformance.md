# Specify fallback and conformance semantics

Relies on: [Key Decisions](../../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#key-decisions), especially capability gaps, verification, and security/performance.

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — add status, fallback, validation, and conformance rules.

Define capability status values `native`, `emulated`, and `unsupported`, with mechanism and proof metadata. Make runtime resolution capability-dependent: missing or unsupported requirements produce an explicit diagnostic and block only the dependent step, not unrelated work.

Restrict fallback to declared alternatives in order. Unsupported or unproven emulated requirements may not be silently degraded and block parity claims. Record Pi 1.11.0 as the exact conformance/smoke-test pin. Require a capability-by-capability matrix for Claude regression and Pi interactive/headless behavior, install/update, conflicts, and absent primitives.
