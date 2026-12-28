# PlanRecovery

Split `spec/lib/commands/shared/PlanRecovery_spec.js` (592 lines). Move setup (`call`, `menu`, `noTty`, `revisionOf`, `commitPlan`, `read`, `changeSpec`, hooks, `planContent`, `indexContent`) into a factory. Use `specTopic.js` (step 01) for the topic constants, seeding and `output`, and `commandResult` for the `DispatchFailure` handling.

## Files to Change

- `spec/support/factories/planRecoveryFixture.js` — new
- `spec/lib/commands/shared/PlanRecovery/staleness_spec.js` — not stale, kind of staleness and options
- `spec/lib/commands/shared/PlanRecovery/menu_spec.js` — without a TTY, with a TTY
- `spec/lib/commands/shared/PlanRecovery/actions_spec.js` — `--restamp`, `--restamp` for `KIND=hub`, `--replan`
- `spec/lib/commands/shared/PlanRecovery/diff_and_errors_spec.js` — `--diff`, errors
- `spec/lib/commands/shared/PlanRecovery_spec.js` — delete
