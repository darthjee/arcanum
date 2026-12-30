# Writes

This part specifies where global writes and unsets target values and the file-safety guarantees that apply.

## Current behaviour

- Shell: `global_config_write` in `arcanum/_lib/global_config.sh` locks `<file>.lock`, writes through `<file>.tmp` and a rename, creates the harness directory when missing, and warns without failing when no location resolves. There is no shell unset.
- Shell: with both `CLAUDE_CONFIG_DIR` and `HOME` unset, `_global_config_file` still resolves to `/.claude/arcanum-config.json`, while the JavaScript code treats the location as unresolved.
- JavaScript: `shared/lib/config/RepoConfigWriter.js` (`write`, `unset`, `update`) uses the same lock protocol and atomic write.
- Both low-level writers treat a file that is not valid JSON as empty and replace it. Only the CLI refuses a malformed file before writing (`readTierForWrite`).
- Besides the CLI, global values are written by migrations through `global_config_write`, by shell config toggles through `config_tier_write`, and by `core/` config classes whose key defaults to the `global` tier.

## Terms

- **Harness file:** `arcanum-config.json` in the harness directory. It is unresolved when both `CLAUDE_CONFIG_DIR` and `HOME` are unset. The shell reader and writer follow this rule too, instead of falling back to `/.claude`.
- **Shared file:** `~/.arcanum/config.json`. It is unresolved when `HOME` is unset.
- **Defines:** a file defines a key when it holds a non-`null` value at the key's full path, the same rule resolution uses. A `null`, a missing key, or a non-object on the way to the key does not define it. An empty string, `false`, `0`, and an empty array do.
- **Effective file:** the harness file when it defines the key, otherwise the shared file when it defines the key.

## Choosing the target

The same rules apply to shell, JavaScript, `core/`, and CLI writers.

### Set

1. An explicit harness target (`--claude-config-dir`) writes that harness file.
2. An explicit shared target (`--shared`, see [cli.md](cli.md#targeting-one-file)) writes the shared file.
3. Otherwise, the harness file when it defines the key.
4. Otherwise the shared file, creating `~/.arcanum/` when needed.

- Only the `--claude-config-dir` flag counts as explicit harness targeting. `CLAUDE_CONFIG_DIR` in the environment only says where the harness file is: harnesses and multi-account setups set it for every command, so treating it as explicit would keep nearly every write out of the shared file.
- A harness directory that does not exist defines nothing, so a default set writes the shared file and does not create the harness directory.
- A harness location that is not a directory cannot hold a file and also defines nothing. The CLI is stricter and keeps refusing it (see [cli.md](cli.md#refusals)).
- A file holding `null` for the key keeps that `null` when the write goes to the shared file. Resolution falls through it, so the write still takes effect.

### Unset

- By default, an unset removes the key from the effective file. When neither file defines the key, it removes a `null` entry from the harness file, or else from the shared file. When neither file holds the key at all, nothing is written.
- With `--claude-config-dir` or `--shared`, only that file is touched.
- An unset removes from one file per call. When the other file still defines the key, the result reports that file and its value, so the user knows the key is not gone. A second unset removes it.
- Removing a key from the shared file affects every harness and account that does not override it.

### Read-modify-write

- `update` (for example adding to a list) picks its target with the set rules.
- The current value it modifies is the effective value: the harness file's when it defines the key, otherwise the shared file's. With `--shared`, it is the shared file's value only.
- So a default update reads and writes the same file whenever either file defines the key. With `--claude-config-dir` on a key only the shared file defines, the result starts from the shared value and is stored as that account's override.
- An unchanged result writes nothing, as today.
- A shell toggle, which reads with `config_tier_read` and then writes, gets the same behaviour: a `global` tier read returns the effective global value.

## Locking

- Each file keeps its lock next to it: `<file>.lock`.
- The default target depends on the harness file's content, so a global `set`, `unset`, or `update` takes the harness lock first, decides under it, and takes the shared lock as well when the shared file is read or written. The order is always harness, then shared, so writers cannot deadlock.
- The harness lock is skipped when the harness location is unresolved or its directory is missing. Taking the lock never creates that directory.
- With `--shared`, only the shared lock is taken.
- The harness lock is held until the shared write finishes, so another writer cannot add the key to the harness file in between.
- A write that predates this change only locks and writes the harness file, so it stays compatible.
- Any lock timeout applies to each lock and reports the lock file that timed out.

## Malformed and missing files

A file is malformed when it is unreadable, not UTF-8, not valid JSON, or not a JSON object. An empty file is not malformed.

- A malformed harness file refuses every default-targeted set, unset, and update: whether it defines the key cannot be known, and a value written to the shared file could be shadowed once the file is repaired.
- A malformed shared file refuses the writes that would touch it. A write that targets the harness file still succeeds; an unset then warns that the shared file could not be checked.
- `--claude-config-dir` and `--shared` involve only the named file for refusals, plus the other one for reporting.
- A malformed file is never overwritten. The shell and shared writers do not meet this today, so the implementation must add it for both global files.
- Unknown content and key order are preserved, and writes stay atomic (`<file>.tmp` and a rename), with the same default permissions as today.
- Neither the shared file nor `~/.arcanum/` is created by a read, a no-op unset, or a refused write.
- When `~/.arcanum` cannot be created, or is not a directory, the write is refused.

## `HOME` unset

- A write whose target is the shared file is skipped with a warning, as the global tier does today. It does not fall back to the harness file, even when `CLAUDE_CONFIG_DIR` is set; the warning says `--claude-config-dir` writes there.
- A write whose target is the harness file, found through `CLAUDE_CONFIG_DIR`, succeeds.

## Reporting

- Every global write names the file that changed. A call that changes nothing says so and names no changed file.
- JavaScript writers return the changed file (or none) and, for an unset, the other file when it still defines the key.
- The shell writer prints one line to stderr naming the key and the file it wrote. Stdout stays unchanged, so callers that capture it are not affected.
- The shell writer keeps its degrade-on-write behaviour: a skipped or refused write warns on stderr, changes nothing, and still exits `0`. A migration does notice it, as [runtime.md](runtime.md#skipped-or-refused-writes) specifies.
- CLI output is specified in [cli.md](cli.md).

The version pointer (`global_config_set_version`) is not a targeted write: it stays with the file it describes, as [runtime.md](runtime.md) specifies.

## Likely implementation surfaces

- Shell: `arcanum/_lib/global_config.sh` and `config_chain.sh`.
- JavaScript: `shared/lib/config/` and the `core/` config classes.
- CLI: `cli/lib/writeTier.js`, `config set`, `unset`, `setup`, the shortcuts, and output formatting.

## Testing

- Target selection when the harness file defines, holds `null` for, shadows, or omits the key.
- Explicit harness and shared targets, and an explicit `CLAUDE_CONFIG_DIR` without the flag.
- Unset across both files, including the report of the remaining value and a second unset.
- Read-modify-write seeding, with and without explicit targets.
- Lock order, concurrent writers, lock timeout, and atomic write.
- Missing harness directory, unset `HOME` with and without `CLAUDE_CONFIG_DIR`, and both unset.
- Malformed files on either side, and unknown-content preservation.
- Every write result names the changed path. All tests use a temporary `HOME`.
