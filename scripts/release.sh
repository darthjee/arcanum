#!/usr/bin/env bash
# Release arcanum: from origin/main to a pushed release tag.
# Usage: release.sh <X.Y.Z | --patch | --minor | --major> [--yes] [--dry-run] [--help]
#
# Creates release/<version> from origin/main, runs that branch's
# scripts/bump-version.sh, commits, pushes, returns to the starting ref, opens
# the PR, polls it until green, squash merges it after a confirmation, waits
# for CI on the merge commit and, after a second confirmation, pushes the tag,
# which publishes (--dry-run stops after the local commit). --yes skips both
# confirmations. With the release pull request already open, running again with
# the same version resumes it, from waiting for CI on. With it merged but the
# version not tagged, running with that version waits for CI on the merge commit
# and tags it; this comes before an open release pull request. See
# `release.sh --help` for the arguments and exit codes, and
# docs/agents/release-runbook.md to finish an interrupted release.
#
# The parts are in scripts/release/. They are all sourced before the first
# checkout, and the last line makes bash read nothing more from this file, so
# switching branches can't change the running script.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_SLUG="darthjee/arcanum"

# shellcheck source=scripts/release/args.sh
source "${SCRIPT_DIR}/release/args.sh"
# shellcheck source=scripts/release/summary.sh
source "${SCRIPT_DIR}/release/summary.sh"
# shellcheck source=scripts/release/preflight.sh
source "${SCRIPT_DIR}/release/preflight.sh"
# shellcheck source=scripts/release/branch.sh
source "${SCRIPT_DIR}/release/branch.sh"
# shellcheck source=scripts/release/checks.sh
source "${SCRIPT_DIR}/release/checks.sh"
# shellcheck source=scripts/release/pr.sh
source "${SCRIPT_DIR}/release/pr.sh"
# shellcheck source=scripts/release/confirm.sh
source "${SCRIPT_DIR}/release/confirm.sh"
# shellcheck source=scripts/release/merge.sh
source "${SCRIPT_DIR}/release/merge.sh"
# shellcheck source=scripts/release/resume.sh
source "${SCRIPT_DIR}/release/resume.sh"
# shellcheck source=scripts/release/resume_merged.sh
source "${SCRIPT_DIR}/release/resume_merged.sh"
# shellcheck source=scripts/release/main_ci.sh
source "${SCRIPT_DIR}/release/main_ci.sh"
# shellcheck source=scripts/release/tags.sh
source "${SCRIPT_DIR}/release/tags.sh"

main() {
  parse_args "$@"
  read_poll_settings
  cd "$REPO_ROOT"

  run_preflight
  resolve_version
  load_remote_refs

  resume_merged_release
  if [[ "$RESUMING_MERGED" -eq 1 ]]; then
    wait_for_main_ci
    tag_release
    return 0
  fi

  check_release_preconditions
  resume_release_pr

  if [[ "$RESUMING" -eq 0 ]]; then
    check_no_release_branch
    create_release_branch
    [[ "$DRY_RUN" -eq 0 ]] || return 0
    open_pr
  fi

  set_open_pr_hint
  wait_for_green
  merge_release_pr
  wait_for_main_ci
  tag_release
}

{ main "$@"; exit; }
