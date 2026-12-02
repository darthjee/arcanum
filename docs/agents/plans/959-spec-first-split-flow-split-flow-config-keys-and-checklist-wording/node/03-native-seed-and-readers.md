# Native seed bullet and Readers rows

**Native seed.** Replace the Specs line in `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` (line ~48) with the C4 bullet, byte for byte. Update the expected text in `core/spec/lib/commands/init-claude/InitClaudeSetupDocsStructure_spec.js` (lines ~127-129).

Two parity specs only pass once scripter and skill-writer have made the same change:
- `core/spec/bin/migrationsSplitChecklistSpecs_spec.js` ("quotes the exact Specs bullet the native seed writes", against `next/003.instructions.md`);
- `core/spec/bin/initClaudeSetupDocsStructureParity_spec.js` (native vs shell seed).

Run them after all three edits.

**Readers rows.** Add two rows to the Readers table in `docs/agents/architecture/config-keys.md`, after `next_step.clear.<skill>`:

| Key | Read via | Reader | Notes |
| --- | --- | --- | --- |
| `arcanum-split-issue.spec_flow` | chain | JS: `core/lib/utils/config/SplitFlowConfig.js` | JS only for now; the split skill reads it through this reader once the "split flow question" issue lands. The default answer the split's flow question pre-selects; it never records which flow an issue took. An unrecognized value falls back to `none` with a warning. See [spec-first split flow](../specs/spec-first-split-flow/interaction.md#config-keys). |
| `arcanum-split-issue.ask_spec_flow` | chain | JS: `core/lib/utils/config/SplitFlowConfig.js` | `false` applies `spec_flow` silently; a full opt-out is `false` with `spec_flow: none`. A non-boolean falls back to `true` with a warning. The repository split checklist cannot opt out. |

## Files to Change
- `core/lib/commands/init-claude/InitClaudeSetupDocsStructure.js` — the C4 bullet.
- `core/spec/lib/commands/init-claude/InitClaudeSetupDocsStructure_spec.js` — expected bullet text.
- `docs/agents/architecture/config-keys.md` — two Readers rows.
