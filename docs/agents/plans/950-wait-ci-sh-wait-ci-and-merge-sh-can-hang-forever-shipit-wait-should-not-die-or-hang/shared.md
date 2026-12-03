# Shared Plan: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

Main plan: [plan.md](plan.md)

## Shared contracts

The `auto-fix-all.ci_timeout_minutes` key entry and `RepoConfig#getCiTimeoutMinutes()` (integer >= 1, fallback `60`), exactly as in [plan.md](plan.md#config-key-auto-fix-allci_timeout_minutes).

## Implementation Steps

### Step 1 — Register the key

Add the `auto-fix-all.ci_timeout_minutes` entry to `shared/lib/config/keys.json`, right after `auto-fix-all.ignored_check_patterns`. Model the number fields on `plan-issues.max-retry-count`. If the `setup` metadata fits (the `ci` section, `order: 2`, prompt "Minutes to wait for CI before giving up"), add it; skip it if the init-claude setup flow cannot handle a number prompt. Update `shared/spec/config/keys_spec.js` if it enumerates entries.

### Step 2 — Add the getter

Add `async getCiTimeoutMinutes()` to `shared/lib/config/RepoConfig.js`, mirroring `getIgnoredCheckPatterns`. It reads through `this._configChain.read(repoPath, 'auto-fix-all', 'ci_timeout_minutes')` and returns the value when it is an integer >= 1, otherwise `60`. Add specs for set, unset, non-numeric, `0` and negative values.

## Files to Change

- `shared/lib/config/keys.json`: new key entry.
- `shared/lib/config/RepoConfig.js`: `getCiTimeoutMinutes()`.
- `shared/spec/config/RepoConfig_spec.js` (or the existing RepoConfig spec file): getter specs.
- `shared/spec/config/keys_spec.js`: only if it lists entries explicitly.

## CI Checks

- `shared/`: `cd shared && yarn lint && yarn test` (CI job: `shared`)
- `core/`: `cd core && yarn test` (CI job: `test`), because `KeyRegistryDefaults_spec.js` in core reads `keys.json`.
