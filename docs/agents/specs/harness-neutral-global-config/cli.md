# CLI

This part outlines `arcanum config` behaviour for the shared and harness-global sources.

## Current behaviour

- The CLI knows three tiers: `local`, `repo`, and `global` (`cli/lib/tierFiles.js`).
- The global directory comes from `--claude-config-dir`, then `CLAUDE_CONFIG_DIR`, then `$HOME/.claude` (`cli/lib/target.js`).
- Global writes are refused when that directory is unresolved, missing, or not a directory (`cli/lib/writeTier.js`).
- A malformed file warns and reads as empty; a write to it is refused.

## Intended decisions

- `get`, `list`, `info`, and `doctor` report harness-global and shared-global sources separately.
- `get --all-tiers` shows source and value provenance rather than silently combining sources.
- `set` and `unset` follow the targeting rules in [writes.md](writes.md), and name the file that changed.
- `setup` helps create or inspect the appropriate effective configuration without moving existing values.
- Shortcuts and help describe the two global files.
- An older CLI does not see the shared file; version-skew handling and `doctor` say so instead of silently reporting a value as unset (see [runtime.md](runtime.md)).
- Existing output stays stable unless it is explicitly source-aware for the second global file.
- No new prompt is expected. Any prompt keeps the TTY-first scripts with the `AskUserQuestion` fallback.

## Open points

All owned by #1111.

- The human and `--json` output shape of the two sources in `get`, `list`, `info`, and `doctor`.
- What `list --global` shows: both files, or the effective value per key.
- Whether a user can target the shared file explicitly, for example to change a value that the harness file shadows.

## Likely implementation surfaces

- CLI config command tree (`cli/lib/commands/config/`), argument parsing, help, shortcuts, formatting, and doctor checks.
- Shared config APIs consumed by the CLI.

## Testing

- Cover `get`, `list`, `info`, `doctor`, `setup`, `set`, `unset`, and explicit targeting.
- Cover source reporting, a missing shared file, older-CLI skew, malformed files, and temporary `HOME` use.
