# Native outcomes and deadline

Add the new classification to `PrChecker#pollOnce` and the per-call deadline to `AutoFixAllWaitCi#run`.

- `PrChecker`:
  - Add `STUCK_CONCLUSIONS = {action_required, stale}` and `PASSING_CONCLUSIONS = {success, neutral, skipped}`.
  - Give `pollOnce` a third argument, `{ capMs, nowFn }`, and implement the contract order: total 0 → commit-date check; `failed`; `stuck\n<names>\n`; `passed\n`; `timeout\n<not-completed names>\n` (earliest `started_at`, falling back to the commit date); otherwise `null`.
  - Wrap the commit-date fetch in `safeFetcher`, so a failure returns `null`.
- Add a commit-date lookup: `GitHubClient`/`GitHubChecksClient` `getCommitDate(sha)` (`GET /repos/{repo}/commits/{sha}` → `commit.committer.date`) and `PrOperations#commitDate(sha)`, following `checkRuns`'s delegation pattern.
- `AutoFixAllWaitCi`:
  - Add `nowFn` (default `Date.now`) and `deadlineMs` deps. `deadlineMs` defaults to `ARCANUM_WAIT_CI_DEADLINE_SECONDS` from `process.env` × 1000, or 540000 when unset or invalid.
  - Read the cap via `this._repoConfig.getCiTimeoutMinutes()`.
  - Loop: poll. If an outcome is decided, return it. If `nowFn() - start >= deadlineMs`, return `'pending\n'`. Otherwise sleep.
  - Update JSDoc.
- `AutoFixAllWaitCiAndMerge`: logic unchanged (it already merges only on `passed`). Update the JSDoc return description.

## Files to Change

- `core/lib/services/PrChecker.js`: new outcomes, cap check.
- `core/lib/commands/auto-fix-all/AutoFixAllWaitCi.js`: deadline loop, `nowFn`/`deadlineMs`, cap read.
- `core/lib/commands/auto-fix-all/AutoFixAllWaitCiAndMerge.js`: JSDoc only.
- `core/lib/utils/github/GitHubChecksClient.js` (and the `GitHubClient` facade if it delegates): `getCommitDate`.
- `core/lib/utils/github/PrOperations.js`: `commitDate`.
