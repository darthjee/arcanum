# Node Plan: Split the oversized auto-fix-all and PR monitor specs

Main plan: [plan.md](plan.md)

## Overview

Split the six listed specs along behavior boundaries, extracting repeated test setup only where it is shared. Preserve the tests and Jasmine discovery while keeping every resulting spec and any new or expanded support file below 300 lines.

## Context

The issue is limited to test organization under `core/spec/`; production code is out of scope. Jasmine discovers `lib/**/*_spec.js`, `bin/**/*_spec.js`, and `release/**/*_spec.js`, so new spec files must keep the `_spec.js` suffix. `c8` excludes `spec/**`, and the tests must continue to exercise the same production behavior without reducing coverage.

## Implementation Steps

### Step 1 — Split the six specs by behavior

Create focused spec files in the existing directories. Use the current top-level behavior groups as boundaries:

- Split `AutoMonitorPrMonitorPr_spec.js` by PR outcome and processing behavior (usage/merged/closed, approved/commented, pending/addressed resolution, and `push_current_branch`).
- Split `autoFixAllCleanupArtifactsParity_spec.js` between successful cleanup and refusal/invalid-repository cases. Extract a parity fixture/helper if both resulting specs share substantial setup.
- Split `AutoFixAllCheckoutFromMain_spec.js` between stubbed-collaborator cases and offline real-repository cases.
- Split `AutoFixAllQueueBlockedEntry_spec.js` between shared blocker behavior and operation-specific `push`/`save` behavior. Reuse `spec/support/factories/autoFixAllQueue.js`; move local helper logic there only if both resulting specs need it.
- Split `AutoFixAllConfig_spec.js` between read behavior (`get`, `isEnabled`) and write behavior (`set`, `toggle`).
- Split `ci_outcomes_spec.js` between pass/fail and ignored-pattern behavior and timeout/pending behavior. Reuse `autoFixAllWaitCiParitySetup.js` and `autoFixAllWaitCiScenarios.js` where they already provide shared setup or scenario data.

Preserve each existing test and assertion, and keep every resulting spec and any support file created or expanded by this work below 300 lines (maximum 299). Keep one-off setup local rather than adding unnecessary shared helpers.

### Step 2 — Validate discovery, cases, and coverage

Run the core specs with coverage and lint. Confirm Jasmine discovers the new `_spec.js` files, every original case remains represented and passes, and the coverage report does not decrease. Confirm all affected and new or expanded support files meet the line limit.

## Files to Change

- `core/spec/lib/commands/auto-monitor-pr/AutoMonitorPrMonitorPr_spec.js` and new sibling specs — split by outcome and processing behavior.
- `core/spec/bin/autoFixAllCleanupArtifactsParity_spec.js` and new sibling specs — separate successful cleanup from refusal and invalid-repository cases.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllCheckoutFromMain_spec.js` and new sibling specs — separate stubbed and real-repository cases.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllQueueBlockedEntry_spec.js` and new sibling specs — separate shared blocker behavior from `push`/`save` cases.
- `core/spec/lib/commands/auto-fix-all/AutoFixAllConfig_spec.js` and new sibling specs — separate reads from writes.
- `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js` and new sibling specs — separate outcome and timing scenarios.
- `core/spec/support/factories/autoFixAllQueue.js`, `core/spec/support/factories/autoFixAllWaitCiParitySetup.js`, `core/spec/support/factories/autoFixAllWaitCiScenarios.js`, and any additional test support file only if needed to share setup across the resulting specs.

## CI Checks

- `core/`: `yarn test` (CI job: `test`).
- `core/`: `yarn lint` (CI job: `checks`).
