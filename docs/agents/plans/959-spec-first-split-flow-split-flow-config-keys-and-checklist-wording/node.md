# Node Plan: Spec-first split flow: split flow config keys and checklist wording

Main plan: [plan.md](plan.md)

## Shared contracts

- **Relies on:** C1 and C2 from shared. `KeyRegistryDefaults_spec` reads `keys.json`, so it fails until the entries exist.
- **Produces:** C3 (`SplitFlowConfig`), which the later "split flow question and Flow A/B issue sets" issue consumes.
- **Writes:** the C4 bullet into the native seed. It must be byte-identical to skill-writer's `next/003` and scripter's shell seed.

See [plan.md](plan.md#shared-contracts) for the exact values.

## Steps

- [01 — Add SplitFlowConfig](node/01-split-flow-config.md)
- [02 — Cover the keys in the defaults drift spec](node/02-defaults-drift-spec.md)
- [03 — Native seed bullet and Readers rows](node/03-native-seed-and-readers.md)

## CI Checks

- `core`: `cd core && yarn test && yarn lint` (CI jobs: `test`, `checks`)

## Notes

- `SplitFlowConfig` must not extend `BooleanKeyConfig`: that class hard-codes a `false` default and per-namespace file layouts.
- No shell reader in this issue.
