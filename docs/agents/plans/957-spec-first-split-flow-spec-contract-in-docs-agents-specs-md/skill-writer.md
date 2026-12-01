# Skill-writer Plan: Spec-first split flow: spec contract in docs/agents/specs.md

Main plan: [plan.md](plan.md)

## Shared contracts

skill-writer relies on architect's final `docs/agents/specs.md` and produces `init-claude/templates/specs.md` equal to that file's contract prefix: byte-identical from the start of the file up to and including the `## Active specs` table separator row `| --- | --- | --- |` plus its newline, and nothing after it (no table rows, no trailing blank line). node's spec enforces exactly this.

## Implementation Steps

### Step 1 — Sync the template with the contract
After architect's edit to `docs/agents/specs.md` is in place, regenerate `init-claude/templates/specs.md` from it rather than editing by hand, e.g. `sed '/^| --- | --- | --- |$/q' docs/agents/specs.md > init-claude/templates/specs.md` (the separator row first appears in the `## Active specs` table; confirm no earlier line matches). This brings in both the new `## Pipeline specs` section and the directory-form hub lines #940 added only to the repo copy (the `<topic>/specs.md` bullet under `## Writing specs`, the `docs/agents/specs/<topic>/specs.md` file-layout line, and "The hub is either `<topic>.md` or `<topic>/specs.md` ..."). Verify with `diff` that the only remaining difference is the two index rows in `docs/agents/specs.md`.

The template stays the byte-for-byte source `arcanum/migrations/repos/next/001.sh` and `init-claude` copy; neither script, `001.md`, nor `migrations.json` changes.

## Files to Change
- `init-claude/templates/specs.md` — re-synced with `docs/agents/specs.md` up to the `## Active specs` table separator row.

## Notes
- `core/spec/bin/migrationsSpecsIndex_spec.js` compares `next/001`'s copy against the template itself, so it follows the change without edits.
- Must merge before the 2.5.0 bump; otherwise `next/001` ships the old template and the fix needs a follow-up migration.
