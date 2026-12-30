# Plan: Shared global config: target, unset and protect global writes

Issue: [1122-shared-global-config-target-unset-and-protect-global-writes.md](../../issues/1122-shared-global-config-target-unset-and-protect-global-writes.md)

## Overview
Give global writes the target rules, lock order, malformed-file refusals and reporting of the spec, in the shell writer, a new shared JavaScript writer and the `core/` config classes. The CLI keeps writing the harness file until #1125.

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [shared](shared.md)
- [scripter](scripter.md)
- [node](node.md) (after `shared`, which it consumes)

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
