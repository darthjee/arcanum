# Split the oversized remaining specs

## Context

Part of #1079. Some of the remaining spec files under `core/spec/` are too big and need to be cleaned up.

## What needs to be done

Owner: `node`. Paths are relative to `core/`.

| Lines | Path |
| --- | --- |
| 374 | `spec/lib/commands/init-claude/InitClaudeSetupDocsStructure_spec.js` |
| 368 | `spec/lib/commands/discuss-issue/DiscussIssueRenderIssue_spec.js` |
| 307 | `spec/bin/migrationsWarnNewlyEffectiveTiers_spec.js` |
| 300 | `spec/bin/arcanumCreateIssue_spec.js` |

- Split them into smaller files.
- Extract common code into factories.
- Extract common behavior into support.

## Acceptance criteria

- [ ] Each resulting file is under 300 lines, including the support files this issue creates or grows.
- [ ] No production code changes.
- [ ] The same test cases still run and pass, with no drop in coverage.
