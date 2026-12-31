# Plan: Define the supported Pi version and parity/conformance matrix

Issue: [1100-define-the-supported-pi-version-and-parity-conformance-matrix.md](../../issues/1100-define-the-supported-pi-version-and-parity-conformance-matrix.md)

## Overview
Update the multi-harness spec hub with the supported Pi version, the conformance matrix, the parity criteria and the test strategy. Documentation only, done by the architect.

## Context
The hub names Pi `1.11.0` and the capability vocabulary but has no per-capability pass criterion or proof.

Spec: [Port Arcanum to Multiple Agent Harnesses](docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md)
Spec revision: `sha256:247f12233378a38f04684ef96e9f4abce5ea42229ad9e7af4089879672c60cac`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 - Update the spec hub
Transcribe the issue's decisions into the hub:

- `### Supported Pi version`: package `@earendil-works/pi-coding-agent` `1.11.0`, Node `>=22.19.0`, justification, and the version policy (refuse older, warn on newer unverified).
- New `## Conformance Matrix`: one row per capability of the stable vocabulary, with baseline, Pi mechanism, expected status, proof id `pi.<capability>` and pass criterion.
- New `## Parity Criteria` and `## Test Strategy`, as listed in the issue.
- `## Open Points`: remove the resolved matrix item and state that none remain.
- `## Fold map`: a row for every new section; update the `hub: Open Points` row.
- `Status` stays `Ready` (#1098 and #1099 are closed).

Relies on: [Adapter Contract and Capability Model](../../specs/port-arcanum-to-multiple-agent-harnesses/specs.md#adapter-contract-and-capability-model)

## Files to Change
- `docs/agents/specs/port-arcanum-to-multiple-agent-harnesses/specs.md` - the sections above

## Notes
- No code, tests or CI changes.
- #1105 (GitHub token not obtained inside Pi) must be resolved before `github.operations` can pass on Pi.
