# Plan: Shared global config: keep a migration pointer per global file

Issue: [1124-shared-global-config-keep-a-migration-pointer-per-global-file.md](../../issues/1124-shared-global-config-keep-a-migration-pointer-per-global-file.md)

## Overview
The migration runner keeps one `.migrations.version` per global file, honours `"origin": "shared"`, falls back to the shared pointer without a harness folder, halts on a skipped or refused global write, and ships a no-op seed entry. Version skew in the CLI is out of scope (#1126).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

- Manifest: optional `"origin": "harness"|"shared"` (default `harness`), valid only with `"applies_to": "global"`; anything else with it is an error.
- `run.sh check` and the no-TTY fallback: `GLOBAL=<v>` is the pointer `harness` entries use (the shared one without a harness folder); `SHARED=<v>` follows it only when a shipped manifest has a `shared` entry.
- The harness folder is present when the harness location resolves and is an existing directory, decided once per run.
- A skipped or refused write during a `script` entry halts the run even when `skippable`; no pointer advances for that version and no later version runs. An unchanged value is not one.
- Seed: a no-op `script` entry, `applies_to: "global"`, in `arcanum/migrations/repos/next/`.
