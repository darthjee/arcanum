# node Plan: Auto-fix-all autonomous pipeline: Needs Input label, defaults and migrations

Main plan: [plan.md](plan.md)

## Shared contracts

- GitHub label `Needs Input`, colour `d93f0b` (same as `Automated`, on purpose).
- Canonical tag `needs_input`. Not in `ACTIONABLE_TAGS`.
- Default pair `Needs Input:d93f0b`, appended after `Spec Fold:a5e3e9` in both `DEFAULT_LABEL_PAIRS`, giving 29 entries.
- Migrations: `arcanum/migrations/repos/next/001.sh` (`repo`, live GitHub label) and `arcanum/migrations/repos/next/002.sh` (`local`, `.claude/state/init-claude-config.json`), both `skippable`, silent and idempotent.
- `001.sh run` output: `Created 'Needs Input' label on <owner/repo>.` or `'Needs Input' label already present on <owner/repo>.`
- `002.sh run` output: `No .claude/state/init-claude-config.json; skipping.`, `'Needs Input' already present in .claude/state/init-claude-config.json.` or `Added 'Needs Input:d93f0b' to .claude/state/init-claude-config.json.`

Spec: [Spec: Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:6b3b27623d8ec11d099885662fa6296f0b04aaaa414933a1a46b581fff46d82a`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Native tables
Add `'Needs Input': 'needs_input'` to `LABEL_TO_TAG` in `core/lib/utils/issue/Tags.js` and append `'Needs Input:d93f0b'` to `DEFAULT_LABEL_PAIRS` in `core/lib/services/LabelConfig.js` (update the "28" JSDoc).
Relies on: [blocker-handling.md#label](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#label)

### Step 2 — Specs
Update `Tags_spec.js`, `LabelConfig_spec.js` and `initClaudeSyncLabelsParity_spec.js` (29 entries). Cover shell and native tag parity and that spawned issues drop `Needs Input`. Add `core/spec/bin/migrationsNeedsInputLabel_spec.js` (created, already present, missing config, re-run), modelled on `migrationsSpecTypeLabels_spec.js`. Name each migration with one full-path string literal, as `per-repo-migrations.md` requires. Run after scripter's work is in place.
Relies on: [blocker-handling.md#testing](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## Files to Change
- `core/lib/utils/issue/Tags.js` — new mapping
- `core/lib/services/LabelConfig.js` — new default pair
- `core/spec/lib/utils/issue/Tags_spec.js`, `core/spec/lib/services/LabelConfig_spec.js`, `core/spec/bin/initClaudeSyncLabelsParity_spec.js` — updated expectations
- `core/spec/bin/migrationsNeedsInputLabel_spec.js` — new

## CI Checks
- `core`: `make core-check` (CI jobs: `test`, `checks`)

## Notes
- `migrationSpecReferences_spec.js` fails on assembled `'repos', 'next'` paths.
