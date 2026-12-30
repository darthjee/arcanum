# CLI

This part outlines config CLI behavior for shared and harness-global sources.

## Intended decisions

- `get`, `list`, `info`, and `doctor` report harness-global and shared-global sources separately where applicable.
- `get --all-tiers` shows source and value provenance rather than silently combining sources.
- `set` and `unset` support explicit harness targeting and otherwise use shared-or-harness write targeting rules.
- `setup` helps create or inspect the appropriate effective configuration without moving existing values.
- Version-skew messaging identifies when an older CLI cannot see the shared file instead of reporting a false unset.
- Existing CLI output remains stable unless it is explicitly source-aware for the new second global tier.

## Likely implementation surfaces

- CLI config command tree, argument parsing, help, shortcuts, formatting, and doctor checks.
- Shared config APIs consumed by the CLI.
- TTY-first setup prompts and existing chat fallback behavior.

## Testing

- Cover get/list/info/doctor/setup/set/unset and explicit targeting.
- Cover source reporting, missing shared file, older-CLI skew, malformed files, and temporary `HOME` use.
