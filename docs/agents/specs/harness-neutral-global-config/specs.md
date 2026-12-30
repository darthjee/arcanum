# Harness-Neutral Global Config

- **Status:** Implementing
- **Origin:** #1109
- **Folded by:** #1114

## Goal

Define a shared global configuration file at `~/.arcanum/config.json` that complements, rather than replaces, the existing harness-global file. It should allow configuration values to be shared across harnesses while preserving the current harness file as the per-account override.

## Scope

### In scope

- Key-by-key resolution across local, repository, harness-global, and shared-global tiers.
- Read and write behavior for shell, JavaScript, core, CLI, migrations, and Docker runtime support.
- Separate source reporting for harness-global and shared-global values.
- Atomic, locked, malformed-file-safe writes and explicit output of the file changed.
- Version-skew, missing-file, and `HOME`-unset behavior.
- Architecture docs and the end-user global config and CLI guides.

### Out of scope

- Resolving each harness's own configuration directory; harness adapters may supply that location later.
- Moving or renaming repository-level `.claude/` configuration files.
- A new environment variable for relocating `~/.arcanum`.
- Removing or deprecating the harness-global file.

## Key Decisions

- Resolution is key-by-key and never array-merges or value-merges across files.
- Precedence is local, repository, harness global, then shared global.
- The harness-global file keeps winning for existing keys and remains the target for writes of keys it already defines.
- A key absent from the harness-global file is written to the shared-global file.
- A file defines a key only when it holds a non-`null` value for it.
- Only the `--claude-config-dir` flag targets a harness file explicitly; `CLAUDE_CONFIG_DIR` only locates it.
- A `--shared` flag targets the shared file, so a shadowed value can be changed.
- Default-targeted writes take the harness lock, then the shared lock, and are refused when the harness file is malformed.
- `global` stays one tier. An `origin` field (`harness` or `shared`) tells its two files apart.
- Global unset removes a key from the effective source and reports if the other source still supplies it.
- The shared file is read-only in Docker mounts and is created only as the result of a write.
- No automatic migration moves existing values.
- Each global file has its own migrations pointer. Without a harness folder, global migrations use the shared one.
- A global migration whose write is skipped or refused halts, and no pointer advances.
- Docker mounts each global file read-only when it exists.
- Existing installs behave the same: a value already in a harness file still wins and is still updated in place. The behaviour changes are that a global write of a key the harness file does not define goes to the shared file, and that, once migrated, an older CLI refuses global writes without `--force`.
- The harness directory keeps the current `CLAUDE_CONFIG_DIR` / `~/.claude` rule. Until the adapters of #1092 exist, a user of another harness who also has a `~/.claude/arcanum-config.json` sees its values override the shared ones.
- This work complements the `config.resolve` capability of #1092 and should land before the Pi.dev parity work.

## Rejected alternatives

- The shared file overrides the harness file: it silently changes existing installs and removes per-account overrides.
- The shared file replaces the harness file through a migration: it breaks multi-account setups.
- Always writing to the shared file: a value in the harness file would shadow the new one.

## Open points

None. Source naming, write targeting, CLI output, migrations, Docker, and version skew are settled.

## Parts

- [resolution.md](resolution.md) — key precedence and fallback behavior.
- [writes.md](writes.md) — write targeting, unset, locking, and malformed-file guarantees.
- [cli.md](cli.md) — CLI operations, source reporting, targeting, and version skew.
- [runtime.md](runtime.md) — migrations, Docker, version skew, and runtime constraints.

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope | `drop` (the folded architecture docs describe the delivered behaviour) |
| hub: Key Decisions | `docs/agents/architecture/shared-state-and-configuration.md` |
| hub: Rejected alternatives | `docs/agents/architecture/shared-state-and-configuration.md` |
| hub: Open points | `drop` (resolved by the enhancement issues) |
| hub: Parts, Fold map | `drop` (spec navigation only) |
| `resolution.md` | `docs/agents/architecture/shared-state-and-configuration.md` |
| `writes.md` | `docs/agents/architecture/shared-state-and-configuration.md` |
| `cli.md` | `docs/agents/architecture/arcanum-cli.md` |
| `runtime.md`: Current behaviour, Likely implementation surfaces, Testing | `drop` (superseded by the delivered code) |
| `runtime.md`: Migration pointers | `docs/agents/architecture/per-repo-migrations.md` |
| `runtime.md`: Docker | `docs/agents/architecture/docker-engine.md` |
| `runtime.md`: Version skew | `docs/agents/architecture/arcanum-cli/targeting.md` |
| `runtime.md`: Constraints | `docs/agents/architecture/shared-state-and-configuration.md` |
