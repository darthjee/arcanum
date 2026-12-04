# Node Plan: Spec-first split flow: shared spec dialogue (spec_dialogue)

Main plan: [plan.md](plan.md)

## Shared contracts

The node agent produces everything in [plan.md → Shared contracts](plan.md#shared-contracts): the `spec-dialogue` registry key, the flags, the output lines, the option sets and the exit codes. Scripter's shim and skill-writer's step rely on them exactly as written there.

## Steps

- [01 — Extract an in-process guarded body push](node/01-extract-guarded-push.md)
- [02 — The spec-dialogue command](node/02-spec-dialogue-command.md)
- [03 — Specs for spec-dialogue](node/03-spec-dialogue-specs.md)

## CI Checks
- `core`: `make core-test` and `make core-lint`, or `yarn test` / `yarn lint` inside `core/` (CI job: `core`).

## Notes
- Reuse the shipped pieces and add no parallel logic:
  - `SpecResolver#explain` for the state and evidence;
  - `SpecRestore#restore` for Restore, which writes only absent paths and never overwrites;
  - `SpecHubPointer.format` / `parse` / `insert` for path validation and pointer placement;
  - `SpecPushGuard.check` through the helper from step 01.
- The message text should match `spec-resolve`'s verdicts. Extract the private `#message` / `#verdict` helpers of `SpecResolve.js` into a shared util (for example `core/lib/utils/spec-hub/SpecVerdict.js`) instead of duplicating them. `spec-resolve`'s output must stay byte-identical.
- `auto-plan-issue` never calls this command, so it has no non-interactive mode beyond the exit-`4` fallback.
