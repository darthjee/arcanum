# Infra Plan: Release script, part two: merge and tag

Main plan: [plan.md](plan.md)

## Overview
Add the second half of the release flow to `scripts/release.sh`, one concern per file in `scripts/release/`, then cover it with tests and document it.

## Context
Part one stops at a green PR (`wait_for_green` in `release/pr.sh`). The new flow is `merge_release_pr`, `wait_for_main_ci`, `tag_release`, run from `main()` after it. A run that stops after the PR exists cannot be resumed until #1044 and #1045, so every stop must say how to finish by hand.

## Steps

- [01 — Confirm and squash merge](infra/01-confirm-and-merge.md)
- [02 — Wait for CI on main](infra/02-wait-for-main-ci.md)
- [03 — Confirm and tag](infra/03-confirm-and-tag.md)
- [04 — Tests](infra/04-tests.md)
- [05 — Runbook and docs](infra/05-runbook-and-docs.md)

## CI Checks
- `scripts/`: `make shell-test` (CI job: `shell-tests`)

## Notes
- Must run on bash 3.2: no `${var,,}`, guard empty arrays under `set -u`.
- Everything read from GitHub is untrusted: validate SHAs against `^[0-9a-f]{40}$` and never `eval`.
- Source every new part in `release.sh` with the others, before the first checkout.
- No per-repo migration: `scripts/` is not in the release zip.
