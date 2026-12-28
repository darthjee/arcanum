# SpecResolver and SpecFoldPreflight

Split both specs (383 and 307 lines). Both use `TOPIC` and `HUB` from `specTopic.js` and `pointer` from step 01 instead of local copies.

## Files to Change
- `spec/support/factories/specResolverWorld.js` — new: temp repo hooks returning `{ repoPath, resolver }`, plus `write`, `link`, `hubWith` and `FLAT_HUB` (reuse the one from `specHubPointer.js` if the value matches).
- `spec/lib/utils/spec-hub/SpecResolver_spec.js` — removed.
- `spec/lib/utils/spec-hub/SpecResolver/pointer_states_spec.js` — no pointer, ready spec, hub without parts, invalid pointer.
- `spec/lib/utils/spec-hub/SpecResolver/invalid_parts_spec.js` — disallowed part links, directory hub, symlinks.
- `spec/lib/utils/spec-hub/SpecResolver/absent_and_history_spec.js` — absent files, unreadable files (still skipped as root), `#resolve with git history`.
- `spec/support/factories/specFoldPreflightFixture.js` — new (distinct from `specPreflightFixture.js`): `hubText`, `SINGLE`, `FOLD_ISSUE`, and hooks returning the repo, issues, preflight and the `addSpec`/`check`/`failures` helpers.
- `spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js` — removed.
- `spec/lib/utils/spec-hub/SpecFoldPreflight/clean_and_errors_spec.js` — clean spec, open-pointers, operational errors.
- `spec/lib/utils/spec-hub/SpecFoldPreflight/checks_spec.js` — complete-map, listed-files, destinations, status, fold-issue, several failures.
- `spec/support/factories/specTopic.js` — header comment: no longer only for `spec-dialogue` and `plan-recovery`.
