# Plan: Add a repo-local /release skill that runs scripts/release.sh

Issue: [1076-add-a-repo-local-release-skill-that-runs-scripts-release-sh.md](../issues/1076-add-a-repo-local-release-skill-that-runs-scripts-release-sh.md)

## Overview
Add `.claude/skills/release/SKILL.md`, a user-only wrapper around `scripts/release.sh`, and mention it in the release runbook. No script changes.

See [skill-writer.md](skill-writer.md) for the full plan. The runbook mention (step 2) is under `docs/agents/`, so `architect` makes it, not `skill-writer`.
