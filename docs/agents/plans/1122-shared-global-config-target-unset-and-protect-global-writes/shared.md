# Shared Plan: Shared global config: target, unset and protect global writes

Main plan: [plan.md](plan.md)

## Shared contracts

`shared/lib/config/GlobalConfigWriter.js`, default export, constructed with optional `{ env, lock, fs }`:

- `write({ namespace, key, value, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, skipped }`
- `unset({ namespace, key, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, remaining, sharedUnchecked }`
- `update({ namespace, key, mutate, shared, claudeConfigDir, timeoutMs })` resolves to `{ changed, file, origin, previous, value, skipped }`

`namespace` is optional as in `RepoConfigWriter`. `origin` is `harness` or `shared`; `file` is `null` when nothing changed; `remaining` is `null` or `{ origin, file, value }`; `skipped` is `null` or `'unresolved'`. Refusals throw `ConfigError` with `code` `MALFORMED`, `NOT_AN_OBJECT` or `UNWRITABLE` and `details`/`file` as `ConfigError` already carries it.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Global writer
Add `GlobalConfigWriter` next to `RepoConfigWriter`, reusing its path helpers and serialization. It covers target choice for set, unset and update (explicit `claudeConfigDir` and `shared`), harness-then-shared lock order (harness lock skipped when unresolved or its directory is missing, never creating it; `shared` takes only the shared lock), decisions taken under the lock, malformed refusals (match what `cli/lib/tierFiles.js#readTierForWrite` treats as malformed; empty file is `{}`), atomic writes, and no creation of `~/.arcanum` on a no-op or refusal. An explicit harness directory that is missing is refused as `UNWRITABLE`. `RepoConfigWriter`'s behaviour for repo and local files and for the CLI stays unchanged.
Relies on: [writes.md](../../specs/harness-neutral-global-config/writes.md)

### Step 2 — Specs
Cover every item of the spec's Testing list that applies to JavaScript, with a temporary `HOME`.

## Files to Change
- `shared/lib/config/GlobalConfigWriter.js` — new
- `shared/spec/` — new specs
- `shared/README.md` — mention the writer, if it lists modules

## Notes
- The CLI is not switched to this writer here (#1125).
