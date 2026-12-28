# Split the shared lib specs

- `sharedLibKeyRegistry_spec.js`: move the shell scripts and helpers (lines 19-140) into a factory, then split by function: `allows_tier_spec.js`, `default_tier_spec.js`, `has_key_and_parity_spec.js`.
- `sharedLibEngineDispatch_spec.js`: split into `routing_spec.js` (lines 45-144), `host_commands_spec.js` (`permission_grant.sh` and `next_step_prompt.sh`) and `gh_commands_spec.js` (both `gh commands` blocks). Put `seedFile`, `removeOrigin` and other shared setup in a factory.

## Files to Change
- `spec/bin/sharedLibKeyRegistry_spec.js`, `spec/bin/sharedLibEngineDispatch_spec.js` — removed.
- `spec/bin/sharedLibKeyRegistry/`, `spec/bin/sharedLibEngineDispatch/` — new specs.
- `spec/support/factories/keyRegistryShell.js`, `spec/support/factories/sharedLibDispatchSetup.js` — new.
