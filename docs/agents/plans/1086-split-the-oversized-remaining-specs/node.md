# Node Plan: Split the oversized remaining specs

Main plan: [plan.md](plan.md)

## Implementation Steps

### Step 1 — Split the four specs
Record the current spec count and coverage (`yarn test` in `core/`). Then split each file below into smaller spec files by behavior, moving shared setup into `spec/support/factories/` and shared example groups into `spec/support/sharedExamples/`. Reuse existing support where it fits.

### Step 2 — Verify
Every resulting spec file and every support file created or grown is under 300 lines. The spec count is unchanged, coverage does not drop, and lint passes. Check `git diff` for no change outside `core/spec/`.

## Files to Change
- `core/spec/lib/commands/init-claude/InitClaudeSetupDocsStructure_spec.js` (374 lines) — split
- `core/spec/lib/commands/discuss-issue/DiscussIssueRenderIssue_spec.js` (368 lines) — split
- `core/spec/bin/migrationsWarnNewlyEffectiveTiers_spec.js` (307 lines) — split
- `core/spec/bin/arcanumCreateIssue_spec.js` (300 lines) — split
- `core/spec/support/` — factories and shared examples

## CI Checks
- `core`: `yarn test` and `yarn lint` (or `make core-check` from the root)

## Notes
- No production code changes.
- Check `core/spec/support/jasmine.json` so new spec files are picked up.
