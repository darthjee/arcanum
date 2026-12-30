# Resolution

This part specifies key-by-key resolution across local state, repository configuration, harness-global configuration, and the shared global configuration.

## Intended decisions

- Preserve the existing tier order: local state, repository config, harness global, then shared global.
- Read the harness-global and shared-global files separately.
- Resolve each key independently; do not merge arrays or objects across files.
- Treat `null` as unset and allow an empty string to stop fallback lookup.
- Ignore a malformed or unreadable one-sided file with the usual config-tier handling while allowing the other side to apply.
- Skip shared-global reads when `HOME` is unset and do not create any file or directory during resolution.
- Report harness-global and shared-global sources separately in inspection output.

## Likely implementation surfaces

- Shell: `arcanum/_lib/global_config.sh`, `arcanum/_lib/config_chain.sh`, and related read helpers.
- JavaScript: `shared/lib/config/` and the core config classes.
- CLI: `get --all-tiers`, `list`, `info`, and `doctor` source reporting.

## Testing

- Cover key precedence and fall-through for all combinations of the four tiers.
- Cover arrays and objects as atomic values rather than merge targets.
- Cover `null`, empty strings, malformed files, missing files, and `HOME` unset.
- Run shell and JavaScript parity checks against a temporary `HOME`.
