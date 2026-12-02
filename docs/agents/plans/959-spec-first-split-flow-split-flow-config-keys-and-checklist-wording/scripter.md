# Scripter Plan: Spec-first split flow: split flow config keys and checklist wording

Main plan: [plan.md](plan.md)

## Shared contracts

Writes the C4 bullet ([plan.md](plan.md#shared-contracts)) into the shell seed. Once unescaped, it must be byte-identical to the native seed (node) and `next/003.instructions.md` (skill-writer). `core/spec/bin/initClaudeSetupDocsStructureParity_spec.js` enforces this.

## Implementation Steps

### Step 1 — Shell seed bullet

Replace the Specs line in `init-claude/scripts/setup_docs_structure_shell.sh` (line ~104) with the C4 bullet. Keep the existing quoting style: backticks escaped as `\`` inside the double-quoted string. The new bullet has no double quotes, so the old `\"write the spec\"` escapes go away. Then run the parity spec and `core/spec/docker/initClaude_spec.js` to confirm both engines seed identical files.

## Files to Change

- `init-claude/scripts/setup_docs_structure_shell.sh` — the C4 bullet.

## CI Checks

- `core`: `cd core && yarn test` (CI job: `test`; the parity specs live in `core/spec/bin/`)

## Notes

- `arcanum/migrations/repos/next/001.sh` only references this script in a comment, so it needs no change.
