# Node Plan: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

Main plan: [plan.md](plan.md)

## Shared contracts

- Relies on `shared` adding `RepoConfig.js#getCiConfigured()` (reads `auto-fix-all.ci_configured`, boolean, default `true`).
- When `ci_configured` is `false` and the head commit's non-ignored check-runs are empty on the very first poll, `PrChecker#pollOnce` must print exactly `passed\n` and exit `0` — byte-identical to `wait_ci_shell.sh`'s equivalent short-circuit (owned by `scripter`), since the two are covered by the existing shell/native parity suite.
- `CHECKS=""` already means, and must continue to mean, "no check-run was ever registered" — no new output value is introduced here.

## Implementation Steps

### Step 1 — Add the `ci_configured` short-circuit

- `core/lib/services/PrChecker.js`: give `pollOnce(prNumber, ignoredPatterns, options)` a new `ciConfigured` option (default `true`). In the existing `filtered.length === 0` branch, when `ciConfigured === false`, return `this._outcome('passed')` immediately — skip the `_commitTime`/`_exceedsCap` call entirely. When `ciConfigured` is `true` (the default), keep today's behavior unchanged (fall through to the cap-based wait). Update the class/method jsdoc to document the new option and this behavior.
- `core/lib/commands/auto-fix-all/AutoFixAllWaitCi.js`: read `ci_configured` via `RepoConfig.js#getCiConfigured()` once per run (same place `ignoredPatterns`/`ci_timeout_minutes` are already read) and pass it through as `pollOnce`'s `ciConfigured` option on every poll call.

### Step 2 — Tests

- `core/spec/lib/services/PrChecker_spec.js`: add cases for `ciConfigured: false` with zero filtered check-runs resolving to `passed` on the first call (asserting `_commitTime`/the commit-date fetch is never invoked), and confirm the default/`ciConfigured: true` case is unchanged (still falls through to the existing cap logic).
- New `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiCiConfigured_spec.js`, mirroring `AutoFixAllWaitCiIgnoredPatterns_spec.js`'s shape (same `stubRepoConfig`/`newWaitCi`/`fakeFetch` factories from `core/spec/support/factories/autoFixAllWaitCi.js`): covers `AutoFixAllWaitCi.js` reading `ci_configured` from config and wiring it through to `PrChecker#pollOnce`.
- `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js` (plus its `core/spec/support/factories/autoFixAllWaitCiScenarios.js` / `autoFixAllWaitCiParitySetup.js` factories, adding a `seedLocalCiConfigured`-style helper alongside the existing `seedLocalCiTimeout`/`seedLocalIgnoredCheckPatterns`): add a new shell-vs-native parity scenario — `ci_configured: false` with zero check-runs — asserting both `wait_ci_shell.sh` and `core/bin/arcanum auto-fix-all-wait-ci` print byte-identical `passed\n` and exit `0`. This scenario exercises `wait_ci_shell.sh` as a black box (owned by `scripter`); it only passes once both sides land.

## Files to Change

- `core/lib/services/PrChecker.js`
- `core/lib/commands/auto-fix-all/AutoFixAllWaitCi.js`
- `core/spec/lib/services/PrChecker_spec.js`
- `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiCiConfigured_spec.js` (new)
- `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js`
- `core/spec/support/factories/autoFixAllWaitCiScenarios.js`
- `core/spec/support/factories/autoFixAllWaitCiParitySetup.js`

## CI Checks

- `core`: `yarn test` (CI job: `test`), `yarn lint` (CI job: `checks`)

## Notes

- No new outcome value — `passed` is reused, so no change is needed to `AutoFixAllWaitCiAndMerge.js`.
