# Infra Plan: Release script, part one: up to a green PR

Main plan: [plan.md](plan.md)

## Overview
`scripts/release.sh` sources one file per concern from `scripts/release/` and runs `main`: parse arguments, preflight, resolve the version, check preconditions, create `release/<version>`, bump, commit, push, open the PR and poll it until green.

## Context
- The issue file holds the full behaviour (arguments, preconditions, green rules, polling, exit codes). Follow it; the steps below only add implementation decisions.
- `scripts/bump-version.sh <X.Y.Z>` is safe for automation (#1040). It writes nothing when already at the version.
- `scripts/` is not in the release zip.
- `main()` must read as the whole release, so later parts (#1043 to #1045) only append to it.

## Conventions for every part
- Header comment: meant to be sourced, globals read and set, functions used from other files (as in `scripts/bump-version/`).
- Bash 3.2 compatible, `set -euo pipefail` in the entry point, under about 150 to 200 lines per file.
- Errors go to stderr through one `fail <exit code> <message>` helper (in `args.sh`), which also prints the PR URL once `PR_URL` is set.
- Every `gh` call passes `-R darthjee/arcanum` (a `REPO_SLUG` global).

## Steps

- [01 — Arguments, branch name and check classification](infra/01-pure-parts.md)
- [02 — Entry point, preflight and release branch](infra/02-branch.md)
- [03 — Open and poll the PR](infra/03-pr.md)

## CI Checks
- repo root: `make shell-test` (CI job: `shell-tests`)

## Notes
- The bump that runs is the one checked out from `origin/main`, while the release script itself is the one sourced from the starting branch.
- `preflight.sh` repeats the bump's tool list so a missing tool fails before the branch is created; keep it in step with `scripts/bump-version/checks.sh`.
