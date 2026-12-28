# Docs and verification

Point the docs at the new directory, then verify: the sorted full spec names are identical to the baseline, `yarn test` and `yarn lint` pass, the coverage summary has not dropped, and `wc -l` shows every new or grown file under 300 lines.

## Files to Change
- `docs/agents/architecture/shared-state-and-configuration.md` — "Defaults drift spec" path becomes `core/spec/lib/utils/config/KeyRegistryDefaults/`.
- `docs/agents/architecture/config-keys.md` — same path change in the `default` bullet.
