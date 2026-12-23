# No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

## Context

The `shipit` label marks a PR as pre-approved, skipping human review and routing it through the auto-merge pipeline: `wait_ci_and_merge.sh` (via `wait_ci_and_merge_shell.sh`) delegates to `wait_ci_shell.sh`, which polls the GitHub Checks API for the PR's head commit and only returns once CI is decided.

When the target repository has no `.github/workflows/` and no CI provider configured at all, the Checks API reports zero check-runs for every poll. `wait_ci_shell.sh`'s classifier (`CLASSIFY_FILTER`) has no branch for "zero check-runs reported": with `$runs | length == 0`, the `passed` branch's `($runs | length) > 0` guard fails, so it falls through to the `$starts | length == 0` branch and emits `use-commit-date` — the same path used when check-runs exist but haven't started yet. `poll_once` then calls `commit_older_than_cap`, which only resolves to `timeout` once the head commit's committer date is older than `auto-fix-all.ci_timeout_minutes` (default 60 minutes).

The practical effect: a `shipit`-labeled PR on a CI-less repo sits open for the full 60-minute cap before the pipeline gives up, and even then it surfaces `OUTCOME=ci-stuck REASON=timeout CHECKS=""` — an empty, unhelpful check list. The guidance that follows ("resolve the check on the CI provider" or add an `ignored_check_patterns` entry) doesn't apply, because there is no CI provider and no check name to ignore. The pipeline should recognize "no CI configured" as its own case, not silently wait out the timeout and then present a misleading CI-stuck prompt.

## What needs to be done

- **`wait_ci_shell.sh` (`CLASSIFY_FILTER` / `poll_once`):** detect "zero check-runs reported for this PR's head commit" as a distinct condition from "check-runs exist but have not started yet." The two currently share the `use-commit-date` branch and are indistinguishable downstream.
- **Outcome handling:** when zero check-runs are (and have stayed) reported, resolve immediately as a pass-through rather than waiting on `commit_older_than_cap`'s hour-long cap — or, if an explicit decision is preferred, add a distinct outcome (e.g. `no-ci`) that is fast and clearly worded, separate from `timeout`/`ci-stuck`.
- **Downstream consumers:** update `wait_ci_and_merge_shell.sh` / `wait_ci_and_merge.sh` and any `auto-fix-all` / `auto-resolve-issue` reporting that currently assumes a `timeout` outcome always means "a CI provider is stuck" — the empty `CHECKS=""` case needs its own message, not the existing "resolve the check on the CI provider" / `ignored_check_patterns` guidance.
- **Docs:** update the header comments in `wait_ci_shell.sh` / `wait_ci.sh` (and `wait_ci_and_merge.sh`'s header, which currently only documents `passed`/`failed`/`stuck`/`pending`/`timeout`) to describe the new no-CI behavior.

## Acceptance criteria

- [ ] A `shipit`-labeled PR on a repository with zero check-runs on its head commit resolves quickly (not after waiting out `auto-fix-all.ci_timeout_minutes`) and is treated as a pass-through for the auto-merge pipeline.
- [ ] The distinction between "zero check-runs ever reported" and "check-runs exist but haven't started" is preserved — a repo that genuinely has slow-starting CI must still get the existing `timeout`/`ci-stuck` behavior after the configured cap.
- [ ] The outcome reported when no CI is configured is clearly worded and does not suggest resolving a check on a CI provider or adding an `ignored_check_patterns` entry.
- [ ] Header comments/docs for `wait_ci_shell.sh`, `wait_ci.sh`, and `wait_ci_and_merge.sh` reflect the new behavior.
