# Node Plan: Shared global config: target, unset and protect global writes

Main plan: [plan.md](plan.md)

## Shared contracts

`shared/lib/config/GlobalConfigWriter.js`, default export, constructed with optional `{ env, lock, fs }`:

- `write({ namespace, key, value, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, skipped }`
- `unset({ namespace, key, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, remaining, sharedUnchecked }`
- `update({ namespace, key, mutate, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, value, skipped }`

`namespace` is optional as in `RepoConfigWriter`. `origin` is `harness` or `shared`; `file` is `null` when nothing changed; `remaining` is `null` or `{ origin, file, value }`; `skipped` is `null` or `'unresolved'`. Refusals throw `ConfigError` with `code` `MALFORMED`, `NOT_AN_OBJECT` or `UNWRITABLE` and `details`/`file` as `ConfigError` already carries it.

Stderr lines (shell and core identical; stdout unchanged; exit `0`):

- `arcanum: wrote <namespace>.<key> to <file>`
- `arcanum: <namespace>.<key> unchanged; no global config file written`
- `Warning: <file> is malformed — '<namespace>.<key>' was not written.`
- `Warning: could not resolve the shared global config (HOME is unset) — '<namespace>.<key>' was not written; --claude-config-dir writes to a harness file.`
- `Warning: could not create the global config directory for <file> — '<namespace>.<key>' was not written.`
- `Warning: <dir> is not a directory — '<namespace>.<key>' was not written.` (explicit harness target only)

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Core config classes
`NamespacedBooleanKeyConfig` sends global-tier `set` and `toggle` through `GlobalConfigWriter` (which owns the locks), printing the lines above to stderr. Toggle keeps flipping the chain-resolved value, computed inside `update`'s `mutate`. A refusal warns, writes nothing and exits `0`, with stdout unchanged. Repo and local tiers are unchanged.
Relies on: [writes.md](../../specs/harness-neutral-global-config/writes.md)

### Step 2 — Specs
Cover targeting, malformed files and reporting with a temporary `HOME`.

## Files to Change
- `core/lib/utils/config/NamespacedBooleanKeyConfig.js` (and `BooleanKeyConfig.js` if a hook is needed)
- `core/spec/` — matching specs

## Notes
- Refusing global writes inside a Docker container belongs to #1123.
