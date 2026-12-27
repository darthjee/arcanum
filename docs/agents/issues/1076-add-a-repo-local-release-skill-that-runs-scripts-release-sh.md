# Issue: Add a repo-local /release skill that runs scripts/release.sh

## Description

Add a repository-local Claude Code skill, `/release`, that performs an arcanum release by running `scripts/release.sh`. It is for this repository only and must not be shipped in the release zip.

`scripts/release.sh` already accepts `--patch`, `--minor` or `--major` (or an explicit `X.Y.Z`), so the script needs no change. `/release minor` runs `scripts/release.sh --minor --yes`.

### Scope

In scope:

- `.claude/skills/release/SKILL.md`, a thin wrapper with no scripts of its own. The `.claude/` folder is excluded from the release zip by `scripts/build_release_zip.sh`, so the skill is not packaged.
- A short mention of `/release` in `docs/agents/release-runbook.md`.

Out of scope:

- Changes to `scripts/release.sh` or `scripts/release/`.
- `--dry-run` through the skill; use the script directly.
- Automatic retries, or recovery of an interrupted release beyond what the script already does.

## Problem

Releasing from a Claude Code session means remembering the script's flags, adding `--yes` because the Bash tool has no stdin, and running it in the background so CI polling does not time out.

## Expected Behavior

- Frontmatter sets `disable-model-invocation: true`, so only the user typing `/release` can start a release.
- Argument: exactly one of `patch`, `minor`, `major` or `X.Y.Z`.
- When the argument is missing, unrecognized or followed by extra text (e.g. `--dry-run`), ask with `AskUserQuestion`, stating that the choice publishes a release. Never drop a flag silently and release anyway.
- Only the recognized bump kind or a validated `X.Y.Z` goes into the command line.
- Run `scripts/release.sh --<kind> --yes` (or `scripts/release.sh X.Y.Z --yes`) from the repository root, in the background, since CI polling can exceed the Bash tool timeout. Wait for it to finish.
- Exit 0: report the pushed tag and the pull request URL.
- Any other exit code: report the script's output and its resume hint. Do not retry with another flag or version.

### Confirmation

Keep `--yes` and add no extra confirmation step. The script's confirmations read stdin, which the Bash tool does not provide, and `--yes` skips both, including the one before the tag push that publishes the release. Typing `/release <kind>` is the consent; `disable-model-invocation` keeps the model from starting it on its own.

Alternatives rejected: a second confirmation in the skill (repeats what the user just typed), and piping answers into the script to stop before the tag (fragile, since a declined prompt and a real error both exit 1).

### Edge cases

- Dirty tree, untracked files included: the script refuses; report it. The skill must therefore be committed before the next release.
- Session closed or background run killed: run `/release X.Y.Z` with the same version; the script resumes an open release pull request, or a merged one that was not tagged.
- Merged but not tagged: the script refuses a bump kind and names the explicit version to run.

## Solution

A single `.claude/skills/release/SKILL.md` implementing the behavior above, plus the runbook mention.

### Testing

- `scripts/build_release_zip.sh --list` lists no `.claude/` path.
- Markdown lint passes and the skill is reviewed; the end-to-end run is verified at the next real release.

### Other concerns

- Backward compatibility: nothing changes for installed arcanum or for running the script by hand.
- Migration: none needed.
- No new root-level folder.

## Benefits

`/release minor` performs a whole release, with no change to the script and nothing added to the release zip.
