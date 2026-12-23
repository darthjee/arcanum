# Issue: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

## Description

The `shipit` label marks a PR as pre-approved, skipping human review and routing it through the auto-merge pipeline: `wait_ci_and_merge.sh` (via `wait_ci_and_merge_shell.sh`) delegates to the CI-wait engine — `wait_ci_shell.sh` on the shell engine, `core/lib/services/PrChecker.js` on the native/docker engine (`engine.mode` decides which one actually runs for a given repo; see `docs/agents/architecture/script-engine.md`) — which polls the GitHub Checks API for the PR's head commit and only returns once CI is decided.

When the target repository has no `.github/workflows/` and no CI provider configured at all, the Checks API reports zero check-runs for every poll. Neither implementation has a branch for "zero check-runs reported": in the shell classifier (`CLASSIFY_FILTER`), `$runs | length == 0` fails the `passed` branch's `> 0` guard and falls through to the `$starts | length == 0` branch, emitting `use-commit-date` — the same path used when check-runs exist but have not started yet. In `PrChecker#pollOnce`, `filtered.length === 0` goes straight into the same cap-then-timeout path. Both then only resolve to `timeout` once the head commit's committer date is older than `auto-fix-all.ci_timeout_minutes` (default 60 minutes).

This bug is present in both implementations independently, and both must be fixed together to preserve the shell/native parity contract the project already enforces (covered by `core/spec/bin/autoFixAllWaitCiParity`).

## Problem

A `shipit`-labeled PR on a CI-less repo sits open for the full 60-minute cap before the pipeline gives up, and even then surfaces `OUTCOME=ci-stuck REASON=timeout CHECKS=""` — an empty, unhelpful check list. The guidance that follows ("resolve the check on the CI provider" or add an `ignored_check_patterns` entry) does not apply, because there is no CI provider and no check name to act on. This is especially disruptive when setting up a brand-new project, which commonly has no CI configured yet.

## Expected Behavior

- With `auto-fix-all.ci_configured: false` explicitly configured: a `shipit`-labeled PR whose head commit reports zero (non-ignored) check-runs resolves immediately as `passed` on the very first poll — no wait, regardless of `ci_timeout_minutes`.
- Without that config (the default, unconfigured case): timing is unchanged from today — a PR with zero check-runs still waits out the full `ci_timeout_minutes` cap. What changes is only the eventual outcomes messaging: when `CHECKS=""` (no check-run was ever registered), the reported reason must say so plainly, and must not suggest resolving a check on a CI provider or adding an `ignored_check_patterns` entry.
- Both implementations (`wait_ci_shell.sh` and `core/lib/services/PrChecker.js`) behave identically, keeping the existing shell/native parity contract.

### Edge cases

- A repo with genuinely slow-starting CI (check-runs exist but have not started) is a distinct condition from "zero check-runs ever registered," and must still get the existing `timeout`/`ci-stuck` behavior after the configured cap, whether or not `ci_configured` is set.
- `ignored_check_patterns` filtering still applies first: if every check-run is filtered out as ignored, the result is the same "zero check-runs" case described above.
- `ci_configured: false` on a repo whose check-runs do appear later (e.g. CI was added but the flag was not updated) is not blocked by the flag: once any check-run is observed, the normal failed/stuck/passed/timeout classification takes over regardless of the flag — the flag only short-circuits the zero-check-runs branch.

## Solution

Add an explicit, human-asserted config key rather than inferring "no CI" from the poll data.

### Changes

- **New config key `auto-fix-all.ci_configured`** (boolean, default `true`/absent) — same 3-tier `config_chain_read` pattern as `ignored_check_patterns`/`ci_timeout_minutes`: registered in `shared/lib/config/keys.json`, documented in `docs/guides/arcanum-repo-config.md` and `docs/agents/architecture/config-keys.md`.
- **`wait_ci_shell.sh` (`CLASSIFY_FILTER` / `poll_once`) and `PrChecker.js` (`pollOnce`):** add an explicit "zero non-ignored check-runs" branch, distinct from "check-runs exist but have not started." When `ci_configured` is `false`, that branch resolves immediately as `passed`. When unconfigured (default), it falls through to the existing cap-based wait, unchanged in timing.
- **Downstream messaging:** `auto-resolve-issue/SKILL.md`'s and `auto-fix-all/SKILL.md`'s `OUTCOME=ci-stuck` user-facing message needs a distinct branch for the `CHECKS=""` case, replacing the "add an `ignored_check_patterns` entry... or resolve the check on the CI provider" guidance with wording that fits "no check was ever registered." `wait_ci_and_merge_shell.sh` / `wait_ci_and_merge.sh` need no changes beyond the `ci_configured` short-circuit, since both already proceed on `passed`.
- **Docs:** header comments in `wait_ci_shell.sh` / `wait_ci.sh` / `wait_ci_and_merge.sh`, the `PrChecker.js` class doc, `docs/agents/architecture/config-keys.md`'s "The CI wait contract" table and `auto-fix-all.*` key rows, and `docs/guides/arcanum-repo-config.md`.

### Options considered

- **A: auto-detect "no CI" from zero check-runs** (optionally after a short grace period, to avoid racing a CI provider that's merely slow to register its first check-run). Rejected: zero check-runs forever is indistinguishable from CI that is configured but silently broken (a workflow file with a syntax error, Actions disabled, a missed webhook). No grace period tells those apart, so auto-passing would be exactly the "CI crashed, so we assume green" failure this pipeline must never produce.
- **B: add a new distinct outcome value** (e.g. `no-ci`) instead of reusing `passed`. Rejected for now: no consumer needs to distinguish "CI passed" from "no CI, by config" to make a different decision, so a new value would ripple into every consumer of the `passed|failed|stuck|pending|timeout` contract for no behavioral benefit.
- **C (chosen): explicit config key, reusing `passed`**, with the default (unconfigured) path keeping today's timing but gaining clearer `CHECKS=""` messaging. No auto-detection, no new outcome value, fully backward compatible.

### Backward compatibility

- Fully backward compatible: the new key defaults to today's behavior (absent/`true`) — no existing repo changes behavior unless it opts in.
- No new outcome value; every existing consumer of `passed|failed|stuck|pending|timeout` needs no contract change.
- Only the `OUTCOME=ci-stuck` message text changes, for the `CHECKS=""` case.

### Testing strategy

- `core/spec/lib/services/PrChecker_spec.js`: unit coverage for the new `ci_configured` short-circuit and the zero-check-runs messaging distinction.
- The relevant `core/spec/lib/commands/auto-fix-all/AutoFixAllWaitCi*_spec.js` files: command-level wiring of the new config key.
- `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js` (plus its `autoFixAllWaitCiScenarios.js` / `autoFixAllWaitCiParitySetup.js` factories): a new shell-vs-native parity scenario covering `ci_configured: false` with zero check-runs.
- There is no standalone shell `test_*.sh` for `wait_ci_shell.sh` today — its shell-side coverage comes entirely through the parity spec, which already invokes it directly.

### Other concerns

- Performance: none — same number of API polls either way.
- Security: none.
- Migration: none — a new, optional, default-absent config key needs no repo migration.
- Script-driven interaction: none — no new prompt or TTY flow.
- New root-level folder: none.

## Benefits

- A `shipit`-labeled PR on a newly-set-up, CI-less repo no longer sits blocked for up to an hour before producing a misleading prompt, once the repo declares `ci_configured: false`.
- The `ci-stuck`/`timeout` message, when no check was ever registered, correctly tells the user there is nothing to resolve on a CI provider.
- A repo whose CI is genuinely broken (not absent) still waits out the cap and surfaces a stuck/timeout report for a human to look at, rather than being silently auto-merged.
- Shell and native implementations stay in parity, covered by the existing parity suite.
