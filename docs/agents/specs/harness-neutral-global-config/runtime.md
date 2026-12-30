# Runtime

This part specifies the global migrations, Docker mounts, version skew, and runtime constraints for sharing a global configuration file across harnesses. The two files, "defines", and write targeting are specified in [writes.md](writes.md).

## Current behaviour

- The global migrations pointer is `.migrations.version` in the harness file, read and written by `global_config_get_version` / `global_config_set_version`.
- `arcanum/migrations/update_per_version.sh` fails a `global`-scoped entry when no global location resolves, and does not advance the pointer past it.
- Migrations write global values through `global_config_write`, which warns and exits `0` when it cannot write.
- Docker (`arcanum/_lib/engine_dispatch_docker.sh`): commands declaring `--needs=global-config` get the harness file mounted read-only, only when it exists, and `CLAUDE_CONFIG_DIR` forwarded. `HOME` is never forwarded.
- The CLI compares each tier's pointer with its own version (`cli/lib/skew.js`).

## Migration pointers

### Ownership

- Each global file has its own `.migrations.version`. A pointer only describes the file it is in, and is never resolved through the key-by-key chain.
- The harness file keeps its current pointer. The shared file gets one only when a migration first targets it.
- No migration moves values between files: existing files stay where they are and keep winning.

### Targeting the shared file

- `applies_to` stays `global`: there is no new scope. A manifest entry may add `"origin": "shared"` to say it concerns the shared file. The default is `harness`, so every shipped entry keeps its meaning. `origin` is invalid with another scope.
- A `harness` entry is satisfied by, and advances, the harness pointer. A `shared` entry is satisfied by, and advances, the shared pointer.
- `run.sh check` and its no-TTY fallback keep `GLOBAL=` for the pointer that `harness` entries use, and add `SHARED=` only when a shipped manifest has a `shared` entry.

### Without a harness folder

- The harness folder is present when the harness location resolves and is an existing directory. This is decided once, at the start of a run, so an entry that creates the folder does not change the pointer mid-run.
- Without it, every `global` entry is satisfied by, and advances, the shared pointer. The runner never creates the harness folder for a pointer or a value.
- When the folder appears later, `harness` entries run again from the harness pointer. Global migrations must therefore be idempotent.
- With `CLAUDE_CONFIG_DIR` and `HOME` both unset, neither file resolves: a pending `global` entry fails as today and no global pointer advances.
- Released entries that edit a harness's own files (such as a Claude Code permission grant) keep their current behaviour. Making them harness-aware belongs to the adapters of #1092.

### Which file a migration writes

- A migration's value writes follow the normal default targeting in [writes.md](writes.md#choosing-the-target), for existing and future `global` entries alike: the harness file when it defines the key, otherwise the shared file. Released scripts need no edit.
- A migration reads the effective value before writing, so a second account does not redo a choice already stored in the shared file.
- An `"origin": "shared"` entry passes the explicit shared target to the writer. `origin` alone does not redirect writes: it only selects the pointer.

### Skipped or refused writes

- The shell writer keeps exiting `0`, so other callers are unaffected.
- While a `script` entry runs, the runner also collects every write the shell writer skipped or refused (malformed file, unresolved location, directory that cannot be created, lock timeout). A write with nothing to change is not one.
- An entry with a collected write fails and halts the run, even when it is `skippable`. No pointer advances for that version and no later version runs, so the entry is retried once the cause is fixed.
- An `instructions` entry runs outside the runner: its instructions must treat the writer's warning as a failure and not record the entry as complete.

### Seed entry

- The release that first reads the shared file ships a no-op `global` entry, like the one that seeded the harness pointer. It moves no values and only advances the pointer, which lets an older CLI notice the newer account (see [Version skew](#version-skew)).

## Docker

- Commands declaring `--needs=global-config` get both global files mounted read-only, each at its host path and each only when it exists as a file. No directory is mounted.
- A missing file is not mounted and reads as no value, exactly as natively. One missing file never affects the other mount.
- Because the container's `HOME` is synthetic, dispatch passes the host's home in an internal variable, `ARCANUM_HOST_HOME`, only when `HOME` is set. Resolution reads it only inside a container, to locate the shared file. It is not a user setting and does not relocate `~/.arcanum` natively. Nested calls forward it with the other container infrastructure variables.
- With `HOME` unset on the host, the shared file is unresolved inside the container too, and nothing is mounted for it.
- With `CLAUDE_CONFIG_DIR` and `HOME` both unset, dispatch leaves `CLAUDE_CONFIG_DIR` unset instead of resolving `/.claude`.
- Global files cannot be written from inside a container. Such a write is refused with a warning and is never made to container-local storage, which would lose it silently.
- Migrations run on the host, so pointers are never written from a container.
- Source and file reporting (`/arcanum-check-config`) shows the same host paths as natively.

## Version skew

### Judging the shared file

- Each global file is compared with the CLI version on its own. A missing file has no skew. A malformed one has none either and is handled as today.
- The pointer counts the migrations that target it. With a harness folder, the shared file counts only `shared` entries; without one, it counts every `global` entry. The build embeds the `shared` versions apart from the `global` ones.
- So a shared file without a pointer, as an ordinary write creates it, is up to date while a harness folder exists. Without a harness folder it counts as `0.0.0`, like a harness file without a pointer today.
- A pointer newer than the CLI is `ahead`: reads warn, and a write to that file exits `5` unless `--force`. A write checks only the file it would write.
- Warnings, `info`, and `doctor` name the file, labelled as in [cli.md](cli.md#naming-the-two-sources).

### Older CLI

- An older CLI cannot be changed and never reads the shared file. Its only signal is its existing `ahead` check: once the seed entry has advanced the harness pointer, it warns that the global config is newer than the CLI, suggests upgrading, and refuses global writes without `--force`.
- That signal does not name the shared file, its `doctor` adds nothing, and it does not reach a user who has not run `/arcanum-migrate` or has no harness folder. The end-user guide says to upgrade the CLI, and that an older one may report a shared value as unset.

### Older install

An older arcanum install does not read the shared file either. The CLI cannot locate installs, so it judges by the harness pointer: a harness file whose pointer is behind the seed release may belong to such an install.

- A global write that lands in the shared file then succeeds, with a note on stderr that the account may not read it until arcanum is updated and migrated.
- `doctor` prints the same note when the shared file holds any preference. It is not a problem and does not change the exit code.
- A missing harness file gives no note.

## Constraints

- The file holds preferences and its version pointer, no secrets, with the same default permissions as the current global file. The extra cost is one small read, only when the earlier sources have no value.
- Keep harness directory resolution in one place, without a harness-specific rule for the shared directory.
- Add no new root-level repository directory and no user-facing environment variable to relocate `~/.arcanum`.

## Likely implementation surfaces

- Migrations: `arcanum/migrations/` (`run.sh`, `select_version.sh`, `update_per_version.sh`, `update_per_file.sh`, `_manifest.sh`, `_pending_versions.sh`, the seed entry) and `arcanum/_lib/global_config.sh`.
- Docker: `arcanum/_lib/engine_dispatch_docker.sh` and the shared-file location in `shared/lib/config/`.
- CLI: `cli/lib/skew.js`, `info`, `doctor`, the write commands, and `cli/scripts/build.mjs`.

## Testing

- Pointer ownership with and without a harness folder, the folder appearing later, and both locations unresolved.
- A skipped and a refused write halting a run without advancing any pointer, including a `skippable` entry.
- Docker mounts for each presence combination of the two files, `HOME` unset, and a refused write in a container.
- Skew for each file: missing, no pointer, ahead, behind, and the older-install note.
- All with a temporary `HOME` and temporary harness directories.
