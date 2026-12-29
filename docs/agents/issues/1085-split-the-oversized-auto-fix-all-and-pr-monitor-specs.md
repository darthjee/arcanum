# Issue: Split the oversized auto-fix-all and PR monitor specs

## Description
Part of #1079. Refactor the six listed oversized test specs in `core/` and the support files needed to split them. Do not expand the work to unrelated specs.

## Problem
The listed specs range from 302 to 381 lines, making the tests harder to navigate and maintain.

## Expected Behavior
Each resulting spec and each test support file created or expanded by this work is under 300 lines (maximum 299). All existing test cases continue to pass with no coverage reduction, and production behavior does not change.

## Solution
Split each spec along coherent behavior or scenario boundaries. Extract repeated setup or scenario construction into factories or support helpers when that removes duplication across resulting specs; leave one-off setup local. Preserve existing assertions and use filenames compatible with Jasmine discovery. Run the affected specs and relevant core test/coverage command, then confirm all existing cases remain and coverage does not decrease.

Files are relative to `core/`. Owner: `node`.

| Lines | Path |
| --- | --- |
| 381 | `spec/lib/commands/auto-monitor-pr/AutoMonitorPrMonitorPr_spec.js` |
| 342 | `spec/bin/autoFixAllCleanupArtifactsParity_spec.js` |
| 332 | `spec/lib/commands/auto-fix-all/AutoFixAllCheckoutFromMain_spec.js` |
| 328 | `spec/lib/commands/auto-fix-all/AutoFixAllQueueBlockedEntry_spec.js` |
| 310 | `spec/lib/commands/auto-fix-all/AutoFixAllConfig_spec.js` |
| 302 | `spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js`

## Benefits
Shorter, behavior-focused specs and reusable test setup should make these suites easier to understand and maintain without changing what they verify.
