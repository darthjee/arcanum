# Infra Plan: Make the version bump safe for automation

Main plan: [plan.md](plan.md)

## Overview
All changes are in the repo's own release tooling under `scripts/`, which is not part of the release zip.

## Context
`scripts/bump-version.sh` was written to be run by hand. The release script (#1042) will run it, always with an explicit `X.Y.Z`. The issue file holds the full expected behaviour.

## Steps

- [01 — Output override for the generators](infra/01-generator-output-override.md)
- [02 — Split the bump script](infra/02-split-script.md)
- [03 — Checks, no-op run and write order](infra/03-safe-bump.md)
- [04 — Tests and docs](infra/04-tests-and-docs.md)

## CI Checks
- `scripts/`: `make shell-test` (CI job: `shell-tests`)

## Notes
- The code must run on bash 3.2 (macOS), as `run_shell_tests.sh` does.
- Removing the default patch bump changes manual usage: a bare `bump-version.sh` now only prints the usage.
- `docs/agents/folder-structure.md` is a one-line docs edit outside `infra`'s usual files; it is included in step 04 so the change ships whole.
- No per-repo migration is needed.
