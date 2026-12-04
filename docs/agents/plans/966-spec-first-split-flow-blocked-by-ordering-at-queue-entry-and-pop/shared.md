# Shared Plan: Spec-first split flow: "blocked by" ordering at queue entry and pop

Main plan: [plan.md](plan.md)

## Shared contracts

Produces the config key `auto-fix-all.queue.blocked_policy`: a string enum `refuse` | `warn`, default `refuse`, tiers `["global", "local"]`, description "How auto-fix-all queue entry handles an id with an unsatisfied blocker".

## Implementation Steps

### Step 1 — Register the key

Add the entry next to `auto-fix-all.finish_on_empty_queue` in `shared/lib/config/keys.json`. If the registry has no enum/string precedent, follow whatever existing string-typed key shape exists (check `KeyRegistry` validation) and add an allowed-values constraint only if the registry supports one.

### Step 2 — Specs

Extend `shared/spec/config/KeyRegistry_spec.js` to cover the new key's default and tiers.

## Files to Change

- `shared/lib/config/keys.json` — new key.
- `shared/spec/config/KeyRegistry_spec.js` — coverage.

## CI Checks

- `shared`: `yarn test` and `yarn lint` in `shared/`.

## Notes

- `core/spec/lib/utils/config/KeyRegistryDefaults_spec.js` and `ShellConfigKeyScan_spec.js` may need updating once the node and scripter work reads the key. Coordinate with node.
