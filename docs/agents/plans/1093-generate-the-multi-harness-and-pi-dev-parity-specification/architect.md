# Architect Plan: Generate the multi-harness and Pi.dev parity specification

Main plan: [plan.md](plan.md)

## Overview
Document the canonical skill source and thin-adapter architecture, capability and reporting contract, migration and security constraints, ownership handoff, and the required verification and Epic sequencing. Keep all output under the spec pipeline and docs index conventions.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)

Spec revision: `sha256:295c3252623c57aedebd5e52e0cd98de4e579ce7fd2be9eb272eaffd611121ea`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Create and synchronize the specification hub
Create or revise `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` so it is the authoritative pipeline hub. Preserve a `Status`, `Origin: #1092`, and `Folded by: #1095` field list, the Goal and sequential Epic-boundary scope, the canonical-source/adapter architecture, stable capability vocabulary, native/emulated/unsupported reporting contract, least-privilege and handoff rules, migration/install requirements, ownership handoff, supported Pi version, verification matrix, and a complete Fold map.

Relies on: [spec hub](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md) for the current agreed architecture and [spec lifecycle](../../architecture.md) for pipeline status and folding rules.

Set the hub status according to formal enhancement state: `Drafting` while enhancement issues remain open, `Ready` only after all formal enhancement issues close, and do not mark `Implementing` during this generation issue.

### Step 2 — Synchronize the specs index and validate acceptance
Add or update the `Port Arcanum to Multiple Agent Harnesses` row in `docs/agents/specs.md`, keeping its Status exactly synchronized with the hub. Confirm the hub pointer is present in issue #1093 and that every part named by the hub exists; this hub is currently a single-file spec, so no missing-part validation is needed unless the hub gains a `## Parts` section.

Relies on: [spec index lifecycle](../../specs.md) and the issue acceptance criteria in [1093](../../../issues/1093-generate-the-multi-harness-and-pi-dev-parity-specification.md).

Validate that the hub and index are consistent, that implementation Epics are ordered and dependency-linked, that Pi.dev work is blocked by foundation work, and that the dedicated future harness-specialist issue is documented for the later implementation split rather than created now.

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` — authoritative multi-harness and Pi.dev parity specification.
- `docs/agents/specs.md` — active-spec summary and synchronized status.

## CI Checks
- `make shell-test` — repository shell tests; run if scripts or migration behavior are touched.

## Notes
- This issue creates or refines specification artifacts only; it does not implement adapters, migration code, installer changes, or the implementation Epics.
- The spec must explicitly defer non-Claude/Pi harnesses while allowing future adapters under the stable contract.
