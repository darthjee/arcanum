# Writes

This part specifies where global writes and unsets target values and the file-safety guarantees that apply.

## Intended decisions

- A global set updates the harness-global file when that file already defines the key.
- Otherwise a global set creates `~/.arcanum/` as needed and writes `~/.arcanum/config.json`.
- An explicit harness configuration directory targets that harness file, including for per-account overrides.
- A global unset removes the key from the effective source and reports whether the other global source still supplies a value.
- Every global write names the file that changed.
- Keep an adjacent lock, perform atomic writes, preserve unknown content, and refuse malformed target files.
- Never create the shared file on reads or failed writes.

## Likely implementation surfaces

- Shell: `arcanum/_lib/global_config.sh` and `config_chain.sh`.
- JavaScript: shared config read/write modules and core config classes.
- CLI: `config set`, `unset`, `setup`, and output formatting.

## Testing

- Verify write targeting when the harness file contains, shadows, or omits the key.
- Verify explicit-target, unset, missing-directory, malformed-file, lock, atomic-write, and unknown-content behavior.
- Verify every write result identifies the changed path.
