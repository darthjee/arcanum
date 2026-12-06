# Engine-dispatch routing spec

Add `core/spec/bin/specDriftEngineDispatch_spec.js`, modelled on `specResolveEngineDispatch_spec.js` but without GitHub faking (the command needs no `gh`). Through the real `arcanum/_lib/spec_drift.sh` shim, it proves that:

- under `engine.mode=shell` and `engine.mode=native`, the shim reaches `core/bin/arcanum` and prints the four check-mode keys for a seeded plan and hub
- under `engine.mode=docker`, with `migration-status.json` saying `native`, it runs native on the host with the "not docker-ready" warning on stderr

This depends on `scripter` adding the shim and the status entry. Run it after those land on the branch.

## Files to Change
- `core/spec/bin/specDriftEngineDispatch_spec.js`: new.
