# Shared Plan: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

Main plan: [plan.md](plan.md)

## Shared contracts

Produce the config key `auto-fix-all.ci_configured` (boolean, 3-tier `config_chain_read` chain, default `true`/absent) that `scripter` reads directly in shell and `node` reads via `RepoConfig.js#getCiConfigured()` to pass into `PrChecker#pollOnce`.

## Implementation Steps

### Step 1 — Register the `ci_configured` key

Add an entry for `auto-fix-all.ci_configured` to `shared/lib/config/keys.json`, mirroring the existing `auto-fix-all.ci_timeout_minutes` entry's shape: `"type": "boolean"`, `"tiers": ["repo", "local"]`, `"default_tier": "repo"`, `"default": true`, with a `"description"` explaining it declares the repo has no CI at all when set to `false`.

### Step 2 — Add the `RepoConfig.js` getter

Add `async getCiConfigured()` to `shared/lib/config/RepoConfig.js`, right alongside `getIgnoredCheckPatterns()`/`getCiTimeoutMinutes()`: calls `this._configChain.read(repoPath, 'auto-fix-all', 'ci_configured')` and returns the value coerced to boolean, defaulting to `true` when absent or not a boolean (same fallback-on-invalid-value convention as `getCiTimeoutMinutes()`).

## Files to Change

- `shared/lib/config/keys.json` — register `auto-fix-all.ci_configured`.
- `shared/lib/config/RepoConfig.js` — add `getCiConfigured()`.
- `shared/spec/config/RepoConfig_spec.js` — unit coverage for `getCiConfigured()`'s default, `true`, `false` and invalid-value cases.

## CI Checks

- `shared`: `yarn lint && yarn test` (CI job: `shared`)

## Notes

- No migration: a new, optional, default-absent key needs no repo migration.
