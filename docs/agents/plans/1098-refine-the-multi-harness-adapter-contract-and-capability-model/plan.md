# Plan: Refine the multi-harness adapter contract and capability model

Issue: [1098-refine-the-multi-harness-adapter-contract-and-capability-model.md](../../issues/1098-refine-the-multi-harness-adapter-contract-and-capability-model.md)

## Overview
This plan resolves the adapter contract and capability-model open point in the multi-harness specification. It keeps the work at the specification/documentation level: it does not implement harness adapters or migration code.

## Context
The hub is the source of truth for the later multi-harness implementation. This issue must turn its adapter/capability open point into a concrete contract, while preserving the existing scope boundary that Claude Code behavior and Pi parity are the first implementation targets.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:295c3252623c57aedebd5e52e0cd98de4e579ce7fd2be9eb272eaffd611121ea`
The spec wins on technical detail; the issue on scope.

## Steps

- [01 — Define the adapter contract](plan/01-define-adapter-contract.md)
- [02 — Define capabilities and skill declarations](plan/02-define-capabilities-and-declarations.md)
- [03 — Specify fallback and conformance semantics](plan/03-specify-fallback-and-conformance.md)
- [04 — Update the hub and validate](plan/04-update-hub-and-validate.md)

## Notes
- This issue establishes durable specification decisions only; implementation details, adapter code, and the later Pi conformance matrix remain follow-on work.
- The new top-level `adapters/` layout is a documentation decision. Ownership and implementation belong to the future `harness` specialist plus the existing owning specialists.
