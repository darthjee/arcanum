# scripter Plan: Auto-fix-all autonomous pipeline: Needs Input label, defaults and migrations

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

### Step 1 — Tag table and default labels
Add `needs_input` <-> `Needs Input` to the header comment, `_tag_label_for` and `_tag_for_label` in `arcanum/_lib/tags.sh`. Append `"Needs Input:d93f0b"` (quoted, it has a space) to `DEFAULT_LABEL_PAIRS`. The spawn filter needs no change.
Relies on: [blocker-handling.md#label](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#label)

### Step 2 — Migrations
Scaffold twice with `arcanum/migrations/generate_next.sh --type script`. Set `001`'s `applies_to` to `repo` in `migrations.json`; `002` stays `local`. Model them on `arcanum/migrations/repos/2.6.0/002.sh` and `003.sh`: `001` lists with `gh label list --limit 1000`, matches case-insensitively and never edits an existing label; `002` uses `init-claude/scripts/write_label_config.sh add` and leaves an existing same-name entry untouched. Fill in `001.md` and `002.md`.
Relies on: [blocker-handling.md#migration](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#migration)

## Files to Change
- `arcanum/_lib/tags.sh` — new tag mapping
- `init-claude/scripts/lib/label_config.sh` — new default pair
- `arcanum/migrations/repos/next/` — `migrations.json`, `001.sh`, `001.md`, `002.sh`, `002.md`

## CI Checks
- `.`: `make shell-test` (CI job: `shell-tests`)

## Notes
- The shell scripts must run on bash 3.2.
