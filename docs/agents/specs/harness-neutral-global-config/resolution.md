# Resolution

This part specifies key-by-key resolution across local state, repository configuration, harness-global configuration, and the shared global configuration.

## Current behaviour

- Three tiers are read, in order: local state (`.claude/state/arcanum-config.json`), repo config (`.claude/configuration/arcanum-repo-config.json`), global (`${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json`).
- The chain is implemented twice: `config_chain_read` / `config_tier_read` in `arcanum/_lib/config_chain.sh` (global file through `_global_config_file` in `global_config.sh`), and `shared/lib/config/ConfigChain.js` (`read`, `readWithSource`, `readTiers`, `tierFile`).
- The CLI resolves tier files on its own in `cli/lib/tierFiles.js`, with a spec that cross-checks them against `ConfigChain`.
- A key's `tiers` entry in `shared/lib/config/keys.json` only filters which tiers are read. It never reorders them.

## Intended decisions

- Precedence: local state, repo config, harness global, then shared global (`~/.arcanum/config.json`).
- Both global files have the same shape and belong to the same `global` tier, so no `tiers` entry in `keys.json` changes.
- Read the harness-global and shared-global files separately.
- Resolve each key independently; do not merge arrays or objects across files.
- The existing rule for several keys in one call still applies: every key is tried in a file before the chain moves to the next one.
- Treat `null` as unset and allow an empty string to stop fallback lookup.
- A malformed or unreadable file on one side is ignored with the usual handling, and the other side still applies.
- A missing `~/.arcanum/` directory or file means no value and no error.
- Skip shared-global reads when `HOME` is unset, and never create a file or directory during resolution.
- `CLAUDE_CONFIG_DIR` pointing at `~/.arcanum` does not collide, since the file names differ.
- The harness directory keeps the current `CLAUDE_CONFIG_DIR` / `~/.claude` rule, resolved in one place so an adapter (#1092) can supply it later.
- Report harness-global and shared-global sources separately in inspection output.

## Source naming

Results keep `tier: "global"` for both files and add `origin`, with value `harness` or `shared`, next to the `file` that names the path.

- `readWithSource` adds `origin` to a global result.
- `readTiers` keeps one entry per tier. The `global` entry holds the effective global `file`, `set`, and `value`, and adds `sources` with one `{ origin, file, set, value }` per global file. When neither file sets the key, `file` is the harness file, or the shared file when the harness location is unresolved.
- `/arcanum-check-config` mirrors this: `global` keeps the effective `file`, `set`, and `value` and adds `sources.harness` and `sources.shared`; `final` adds `origin` when its source is `global`.
- CLI output is specified in [cli.md](cli.md).

## Likely implementation surfaces

- Shell: `arcanum/_lib/global_config.sh`, `arcanum/_lib/config_chain.sh`, and related read helpers.
- JavaScript: `shared/lib/config/`, the `core/` config classes, and `cli/lib/tierFiles.js`.
- Inspection: `/arcanum-check-config` (`core/lib/commands/arcanum-check-config/ArcanumCheckConfig.js`) and the CLI's `get --all-tiers`, `list`, `info`, and `doctor`.

## Testing

- Cover key precedence and fall-through for all combinations of the four files.
- Cover arrays and objects as atomic values rather than merge targets.
- Cover `null`, empty strings, malformed files, missing files, and `HOME` unset.
- Run shell and JavaScript parity checks against a temporary `HOME`, never the developer's real `~/.arcanum`.
