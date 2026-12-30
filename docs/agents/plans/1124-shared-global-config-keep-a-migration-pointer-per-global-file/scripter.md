# Scripter Plan: Shared global config: keep a migration pointer per global file

Main plan: [plan.md](plan.md)

## Shared contracts

See [plan.md](plan.md#shared-contracts); this agent produces all of them.

## Implementation Steps

### Step 1 — Pointers, origin, write collection and seed
In `global_config.sh` let the version pointer be read and written per origin, and let the runner collect skipped or refused writes while the writer still exits 0. In the runner chain add `origin`, pointer selection, pending-version computation, halting and `SHARED=`. Scaffold the seed entry with `generate_next.sh`.
Relies on: [Migration pointers](../../specs/harness-neutral-global-config/runtime.md#migration-pointers)

## Files to Change
- `arcanum/_lib/global_config.sh`, `arcanum/_lib/test_global_config.sh`
- `arcanum/migrations/{_manifest.sh,_pending_versions.sh,run.sh,select_version.sh,update_per_version.sh,update_per_file.sh}`
- `arcanum/migrations/repos/next/` (seed entry)

## Notes
- Bash 3.2 compatible.
