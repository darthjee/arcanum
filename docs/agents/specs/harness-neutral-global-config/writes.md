# Writes

This part specifies where global writes and unsets target values and the file-safety guarantees that apply.

## Current behaviour

- Shell: `global_config_write` in `arcanum/_lib/global_config.sh` locks `<file>.lock`, writes through `<file>.tmp` and a rename, and warns without failing when no location resolves. There is no shell unset.
- JavaScript: `shared/lib/config/RepoConfigWriter.js` (`write`, `unset`, `update`) uses the same lock protocol and atomic write.
- Both low-level writers treat a file that is not valid JSON as empty and replace it. Only the CLI refuses a malformed file before writing (`readTierForWrite`).
- Besides the CLI, global values are written by migrations through `global_config_write`, and by `core/` config classes whose key defaults to the `global` tier.

## Intended decisions

- A global set updates the harness-global file when that file already defines the key, so the write always takes effect.
- Otherwise a global set creates `~/.arcanum/` as needed and writes `~/.arcanum/config.json`.
- Targeting a config dir explicitly (`--claude-config-dir`) writes that harness file, for per-account overrides.
- A global unset removes the key from the effective file and reports when the other global file still provides a value.
- Every global write names the file that changed.
- Keep the lock next to the target file, write atomically, preserve unknown content, and never overwrite a malformed file. The shell and shared writers do not meet the last guarantee today, so the implementation must add it for both global files.
- A write of the shared file with `HOME` unset is skipped with a warning, as the global tier does today.
- Never create the shared file on reads or failed writes.

## Open points

All owned by #1111.

- Whether a harness file holding `null` for a key "defines" it.
- How the target is chosen safely when it depends on the harness file's content and each file has its own lock.
- Whether an explicit `CLAUDE_CONFIG_DIR`, without the flag, counts as explicit targeting.
- Which file a read-modify-write (`update`, for example adding to a list) reads from and writes to.
- What a global write does when the resolved harness directory does not exist. The CLI refuses it today (exit `4`), although the shared file could still take the value.

## Likely implementation surfaces

- Shell: `arcanum/_lib/global_config.sh` and `config_chain.sh`.
- JavaScript: `shared/lib/config/` and the `core/` config classes.
- CLI: `cli/lib/writeTier.js`, `config set`, `unset`, `setup`, the shortcuts, and output formatting.

## Testing

- Verify write targeting when the harness file contains, shadows, or omits the key.
- Verify explicit-target, unset, missing-directory, malformed-file, lock, atomic-write, and unknown-content behaviour.
- Verify every write result identifies the changed path.
