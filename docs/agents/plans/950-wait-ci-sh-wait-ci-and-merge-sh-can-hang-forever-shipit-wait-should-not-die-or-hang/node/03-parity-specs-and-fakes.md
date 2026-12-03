# Parity specs and fakes

Add shell-vs-native parity cases for every new outcome. Make them deterministic by driving time through fixture timestamps and `ARCANUM_WAIT_CI_DEADLINE_SECONDS=0`, never through real waiting:

- `stuck`: one `success` run plus one `action_required` run.
- `passed` with `neutral`/`skipped` runs.
- `timeout`: an in-progress run with `started_at: "2000-01-01T00:00:00Z"`.
- `pending`: an in-progress run with `started_at: "2999-01-01T00:00:00Z"` and the deadline at `0`.
- `timeout` with no runs: an empty check-runs list and an old commit date.

Mirror the cases in the `…AndMergeParity` suite (no merge happens on non-`passed` outcomes). Extend the fakes to serve the commit endpoint:

- `fakeGhBin.js`: `gh api repos/<slug>/commits/<sha>` returns `FAKE_GH_COMMIT_DATE`.
- `fakeGithubApiFetchPreload.js`: `GET /repos/<repo>/commits/<sha>` returns `FAKE_FETCH_COMMIT_DATE`.

Default both to a recent date, so existing cases are unaffected. Also make sure `ARCANUM_WAIT_CI_DEADLINE_SECONDS` reaches the native process in `engine_dispatch_spec.js`'s routing cases (the shim allowlist from `scripter`).

## Files to Change

- `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js`
- `core/spec/bin/autoFixAllWaitCiAndMergeParity/ci_outcomes_spec.js`
- `core/spec/bin/autoFixAllWaitCiParity/engine_dispatch_spec.js` (env passthrough case)
- `core/spec/support/utils/fakeGhBin.js`
- `core/spec/support/utils/fakeGithubApiFetchPreload.js`
- `core/spec/support/factories/autoFixAllWaitCiParitySetup.js` / `autoFixAllWaitCiAndMergeParitySetup.js` (if seeding helpers need it)
