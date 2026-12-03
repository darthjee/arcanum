# Bin-level routing spec
Add a native-only routing spec that runs the real `arcanum/_lib/spec_resolve.sh` shim end to end, modelled on `core/spec/bin/arcanumCheckConfig_spec.js` (no parity spec, since there is no shell twin). It proves:

- In `engine.mode` `shell` and `native`, the shim reaches `core/bin/arcanum spec-resolve`. Use a temporary git repo and an issue body with no pointer, served through the repo's existing GitHub fake or stub mechanism for native specs, so the spec stays offline; the expected output is `STATE=none`.
- Under `engine.mode=docker`, with the status `native`, it runs native on the host with the documented warning.
- A missing `<issue_id>` gives a usage error and exit `1`.

## Files to Change
- `core/spec/bin/specResolve_spec.js` — new routing spec.
