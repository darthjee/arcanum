# Runtime

This part outlines migrations and runtime constraints for sharing a global configuration file across harnesses.

## Current behaviour

- The global migrations pointer is `.migrations.version` in the harness file, read and written by `global_config_get_version` / `global_config_set_version`.
- `arcanum/migrations/update_per_version.sh` fails a `global`-scoped entry when no global location resolves, and does not advance the pointer past it.
- Migrations write global values through `global_config_write`.
- Docker (`arcanum/_lib/engine_dispatch_docker.sh`): commands declaring `--needs=global-config` get the harness file mounted read-only, only when it exists, and `CLAUDE_CONFIG_DIR` forwarded.
- The CLI compares each tier's pointer with its own version (`cli/lib/skew.js`).

## Intended decisions

- No migration is needed: existing files stay where they are and keep winning, and nothing is moved automatically.
- The pointer stays with the file it describes: the harness file keeps its current pointer, and the shared file gets its own only when a migration first targets it.
- When there is no harness file location, global migrations use the shared file.
- Docker mounts the shared file read-only, alongside the harness one, for commands that declare `--needs=global-config`.
- An older `arcanum` CLI does not see the shared file; version-skew handling and `doctor` say so instead of silently reporting a value as unset.
- The file holds preferences only, no secrets, with the same default permissions as the current global file. The extra cost is one small read, only when the earlier sources have no value.
- Keep harness directory resolution in one place, without a harness-specific rule for the shared directory.
- Add no new root-level repository directory and no environment variable to relocate `~/.arcanum`.

## Open points

All owned by #1112.

- How a migration declares that it targets the shared file.
- Which file an existing or future `global`-scoped migration writes, given that a key absent from the harness file now goes to the shared one.
- How an existing shared file without a pointer is reported by version skew.
- How an older CLI, which cannot be changed, can be made to report that it does not see the shared file.
- What the Docker mount does when either file is missing.
- Whether a migration must fail, and keep its pointer, when its global write is skipped or refused (the shell writer warns and exits `0`, see [writes.md](writes.md#reporting)).

## Likely implementation surfaces

- Migration version-pointer logic and config migration dispatch (`arcanum/migrations/`).
- Docker engine mounts and command capability declarations.
- `cli/lib/skew.js` and `doctor`.

## Testing

- Cover migration pointer ownership and the no-harness-location behaviour.
- Cover Docker read-only shared and harness mount combinations.
- Cover version skew and runtime behaviour with a temporary `HOME` and temporary harness directories.
