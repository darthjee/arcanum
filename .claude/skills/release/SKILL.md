---
name: release
description: Releases arcanum from this repository by running scripts/release.sh with --patch, --minor, --major or an explicit X.Y.Z. Merges and publishes without asking. Local to the arcanum repo, not shipped in the release zip. Usage: /release minor
disable-model-invocation: true
---

# Release

Thin wrapper around `scripts/release.sh`. See `docs/agents/release-runbook.md`
for the full flow and how to finish an interrupted release.

## 1. Read the argument

The argument must be exactly one of:

- `patch`, `minor` or `major`;
- an explicit `X.Y.Z` (strict semver: three dot-separated numbers without
  leading zeros, no `v` prefix, no suffix).

If it is missing, unrecognized or followed by any extra text (e.g.
`minor --dry-run`), ask with `AskUserQuestion` (patch, minor, major), and state
in the question that the choice publishes a release. Never drop a flag or extra
text and release anyway. For a dry run, the user runs the script directly.

The answer must follow the same rule. If it does not, or the user dismisses the
question, stop without running anything.

## 2. Run the release

From the repository root, run one of:

- Bump kind: `scripts/release.sh --<kind> --yes` (e.g. `--minor --yes`)
- Explicit version: `scripts/release.sh X.Y.Z --yes`

Only the recognized kind or the validated version goes into the command line,
never the raw argument or answer.

Run it in the background, because it polls CI and can take longer than the Bash
tool's timeout, and wait for it to finish.

`--yes` is required: the script's confirmations read stdin, which the Bash tool
does not provide. It skips both, including the one before the tag push that
publishes the release. Add no confirmation of your own: the user typing the
command is the consent.

## 3. Handle the outcome

- **Exit 0**: report the pushed tag and the pull request URL from the output.
- **Any other exit code**: report the script's output and its resume hint. Do
  not retry with another flag or version.

An interrupted run (session closed, background run killed) is resumed by the
user with `/release X.Y.Z`, using the same version; see
`docs/agents/release-runbook.md`.
