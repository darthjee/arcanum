# Infra Plan: Resume a merged release PR with a missing tag

Main plan: [plan.md](plan.md)

## Overview
Add `scripts/release/resume_merged.sh` and run it before the release preconditions, which currently reject the merged, untagged state.

## Context
- `main()` in `scripts/release.sh` runs `run_preflight`, `resolve_version`, `check_release_preconditions`, `resume_release_pr`, then the CI waits, merge and `tag_release`.
- `check_current_version_released` refuses an untagged current version, and `resolve_version` computes V+1 for `--patch`/`--minor`/`--major`.
- `wait_for_main_ci` needs only `MERGE_SHA`; `tag_release` needs `VERSION`, `BASE_SHA` and `MERGE_SHA`.
- Everything read from GitHub is untrusted data and is never evaluated.

## Steps

- [01 — Add resume_merged.sh and wire it in](infra/01-add-resume-merged.md)
- [02 — Update hints, usage and the tag prompt](infra/02-update-messages.md)
- [03 — Test the merged resume](infra/03-add-tests.md)
- [04 — Update the runbook](infra/04-update-runbook.md)

## CI Checks
- `scripts/`: `make shell-test` (CI job: `shell-tests`)

## Notes
- A PR head with more than one commit on top of its base (fixed by hand, or updated from `main`) has a head parent that differs from the merge commit's parent, so the `main` moved guard refuses it and tagging stays manual. This is intended.
- The commit subject is not checked: GitHub appends `(#N)` on squash.
