# Plan: Make the version bump safe for automation

Issue: [1040-make-the-version-bump-safe-for-automation.md](../../issues/1040-make-the-version-bump-safe-for-automation.md)

## Overview
Require an explicit version, run every check and both doc generators before the first write, make a second run a no-op, and split `scripts/bump-version.sh` into sourced parts.

See [infra.md](infra.md) for the full plan.
