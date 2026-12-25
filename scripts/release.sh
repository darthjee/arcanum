#!/usr/bin/env bash
# Release arcanum, up to a green pull request.
# Usage: release.sh <X.Y.Z | --patch | --minor | --major> [--yes] [--dry-run] [--help]
#
# Creates release/<version> from origin/main, runs that branch's
# scripts/bump-version.sh, commits, pushes, returns to the starting ref, opens
# the PR and polls it until green (--dry-run stops after the local commit).
# Merging and tagging are done by hand. See `release.sh --help` for the
# arguments and exit codes.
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

main() {
  parse_args "$@"
  read_poll_settings
  cd "$REPO_ROOT"

  run_preflight
  resolve_version
  check_release_preconditions

  create_release_branch
  [[ "$DRY_RUN" -eq 0 ]] || return 0

  open_pr
  wait_for_green

  echo "The release pull request is green: ${PR_URL}"
  echo "Merging it and tagging ${VERSION} are done by hand."
}

{ main "$@"; exit; }
