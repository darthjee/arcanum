# skill-writer Plan: Add a repo-local /release skill that runs scripts/release.sh

Main plan: [plan.md](plan.md)

## Overview
Write the `/release` skill, a thin wrapper with no scripts of its own.

## Context
`scripts/release.sh` takes `X.Y.Z` or `--patch` / `--minor` / `--major`. Its two confirmations read stdin, which the Bash tool does not provide, so the skill passes `--yes`, which also skips the confirmation before the publishing tag push. `.claude/` is already excluded from the release zip.

## Implementation Steps

### Step 1 — Write the skill (skill-writer)
Create `.claude/skills/release/SKILL.md`. A checkout may already hold an untracked draft of this file; update it rather than start over, noting that it lacks `disable-model-invocation` and the rule for extra arguments.

- Frontmatter: `name: release`, a `description` ending in `Usage: /release minor`, and `disable-model-invocation: true`.
- Argument: exactly one of `patch`, `minor`, `major` or `X.Y.Z` (strict semver, no `v`). When it is missing, unrecognized or followed by extra text (e.g. `--dry-run`), ask with `AskUserQuestion`, stating that the choice publishes a release. Never drop a flag and release anyway.
- Only the recognized kind or the validated version goes into the command line.
- Run `scripts/release.sh --<kind> --yes` or `scripts/release.sh X.Y.Z --yes` from the repository root, in the background, and wait for it to finish.
- No extra confirmation: the user typing the command is the consent.
- Exit 0: report the pushed tag and the pull request URL.
- Other exit codes: report the output and the script's resume hint; do not retry with another flag or version. An interrupted run is resumed with `/release X.Y.Z`; see `docs/agents/release-runbook.md`.

### Step 2 — Mention the skill in the runbook (architect)
In `docs/agents/release-runbook.md`, under "Normal use", say that from Claude Code `/release patch|minor|major|X.Y.Z` runs the script with `--yes`, so it merges and publishes without asking.

## Files to Change
- `.claude/skills/release/SKILL.md` — new skill.
- `docs/agents/release-runbook.md` — mention of `/release`.

## CI Checks
No CI job covers these files. Locally:
- `scripts/build_release_zip.sh --list` must list no `.claude/` path.

## Notes
- The script refuses a dirty tree, untracked files included, so the skill must be committed (and merged) before the next release.
- The end-to-end run can only be verified at the next real release.
