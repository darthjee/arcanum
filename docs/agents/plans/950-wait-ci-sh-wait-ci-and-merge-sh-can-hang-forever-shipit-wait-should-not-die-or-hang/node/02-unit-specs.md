# Unit specs

Extend the existing suites, using the injected `sleepFn`, a fake `nowFn` and fixture timestamps:

- `AutoFixAllWaitCiOutcomes_spec.js`:
  - `neutral`/`skipped` → `passed`.
  - `action_required`/`stale` → `stuck` with names.
  - `failed` beats `stuck`.
  - In-progress runs with an old `started_at` → `timeout` with the not-completed names.
  - No runs and an old commit date → `timeout` with no names.
  - No runs and a recent commit date, deadline reached → `pending`.
  - Deadline `0` → exactly one poll, then `pending`.
- `AutoFixAllWaitCiTransientErrors_spec.js`: a failing commit-date fetch is treated as undecided, never `timeout`.
- `AutoFixAllWaitCiIgnoredPatterns_spec.js`: an ignored `action_required` run does not make the result `stuck`.
- `AutoFixAllWaitCiAndMerge_spec.js`: `stuck`/`pending`/`timeout` are returned unchanged and `prMerge` is never called.
- `PrChecker` specs (if a dedicated spec exists) and specs for the new `commitDate`/`getCommitDate` methods.
- `core/spec/support/factories/autoFixAllWaitCi.js`: allow injecting `nowFn`, `deadlineMs` and the cap.
- `KeyRegistryDefaults_spec.js`: covers the new key's default, if it enumerates keys.

## Files to Change

- `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiOutcomes_spec.js`
- `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiTransientErrors_spec.js`
- `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiIgnoredPatterns_spec.js`
- `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCiAndMerge_spec.js`
- `core/spec/support/factories/autoFixAllWaitCi.js`
- `core/spec/lib/utils/config/KeyRegistryDefaults_spec.js` (if needed)
- the spec files for `PrChecker`, `PrOperations` and `GitHubChecksClient`
