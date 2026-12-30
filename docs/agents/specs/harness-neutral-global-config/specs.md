# Harness-Neutral Global Config

- **Status:** Drafting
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

### Out of scope

- Resolving each harness's own configuration directory; harness adapters may supply that location later.
- Moving or renaming repository-level `.claude/` configuration files.
- A new environment variable for relocating `~/.arcanum`.
- Removing or deprecating the harness-global file.
- Full implementation in this generation issue; the linked parts are intentional outlines.

## Key Decisions

- Resolution is key-by-key and never array-merges or value-merges across files.
- Precedence is local, repository, harness global, then shared global.
- The harness-global file keeps winning for existing keys and remains the target for writes of keys it already defines.
- A key absent from the harness-global file is written to the shared-global file.
- Global unset removes a key from the effective source and reports if the other source still supplies it.
- The shared file is read-only in Docker mounts and is created only as the result of a write.
- No automatic migration moves existing values.

## Parts

- [resolution.md](resolution.md) — key precedence and fallback behavior.
- [writes.md](writes.md) — write targeting, unset, locking, and malformed-file guarantees.
- [cli.md](cli.md) — CLI operations, source reporting, targeting, and version skew.
- [runtime.md](runtime.md) — migrations, Docker, version skew, and runtime constraints.

## Fold map

| Part / section | Destination |
| --- | --- |
| `hub: Goal, Scope` | `drop` (the implementation docs derive feature behavior from the issue and parts) |
| `hub: Key Decisions` | `docs/agents/architecture.md` (summary) and `docs/agents/architecture/shared-state.md` (shared config behavior) |
| `resolution.md` | `docs/agents/architecture/shared-state.md` and `docs/agents/architecture/config-resolution.md` |
| `writes.md` | `docs/agents/architecture/shared-state.md` and `docs/agents/architecture/config-resolution.md` |
| `cli.md` | `docs/agents/architecture/config-resolution.md` and `docs/agents/cli.md` |
| `runtime.md` | `docs/agents/architecture/runtime.md` and `docs/agents/architecture/docker.md` |
