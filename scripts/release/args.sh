# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Usage, the error helper and argument handling for scripts/release.sh.
# Meant to be sourced, not run.
#
# Globals read:  PR_URL (pr.sh; optional)
# Globals set:   SEMVER_PATTERN and SEMVER_REGEX (at source time),
#                VERSION_ARG, BUMP_KIND, ASSUME_YES, DRY_RUN
# Functions used from other files: none

# Strict X.Y.Z: no 'v' prefix, no leading zeros.
SEMVER_PATTERN='(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)'
SEMVER_REGEX="^${SEMVER_PATTERN}\$"

print_usage() {
  cat <<'USAGE'
Usage: release.sh <X.Y.Z | --patch | --minor | --major> [--yes] [--dry-run] [--help]

Takes origin/main up to a green release pull request: creates
release/<version>, bumps the version, commits, pushes, opens the PR and waits
for CI. It stops at a green PR: merging and tagging are done by hand.

  X.Y.Z      the version to release (strict semver, no 'v', no leading zeros)
  --patch    next patch of arcanum.version on origin/main
  --minor    next minor
  --major    next major
  --yes      accepted; has no effect yet (there are no confirmations)
  --dry-run  create and commit the release branch locally; no push, no PR
  --help     show this help

Environment: RELEASE_POLL_INTERVAL (seconds, default 30) and
RELEASE_POLL_TIMEOUT (seconds, default 1800).

Exit codes: 0 green PR or successful dry run, 1 general error, 2 bad
arguments, 3 CI failed, 4 conflicts, 5 cannot merge or timed out.
USAGE
}

# fail <exit code> <message>: reports on stderr, with the PR URL once there is
# a PR, and exits.
fail() {
  local code="$1"
  shift
  echo "Error: $*" >&2
  if [[ -n "${PR_URL:-}" ]]; then
    echo "Pull request: ${PR_URL}" >&2
  fi
  exit "$code"
}

# Reports a bad command line, with the usage, and exits 2.
usage_error() {
  echo "Error: $*" >&2
  print_usage >&2
  exit 2
}

# Takes the script's arguments: sets VERSION_ARG (explicit version) or
# BUMP_KIND (patch, minor, major), plus ASSUME_YES and DRY_RUN (0 or 1).
parse_args() {
  VERSION_ARG=""
  BUMP_KIND=""
  ASSUME_YES=0
  DRY_RUN=0

  local arg versions=0
  for arg in "$@"; do
    case "$arg" in
      --help)
        print_usage
        exit 0
        ;;
      --yes) ASSUME_YES=1 ;;
      --dry-run) DRY_RUN=1 ;;
      --patch | --minor | --major)
        BUMP_KIND="${arg#--}"
        versions=$((versions + 1))
        ;;
      -*) usage_error "unknown flag: ${arg}" ;;
      *)
        [[ "$arg" =~ $SEMVER_REGEX ]] \
          || usage_error "the version must look like semver X.Y.Z, got: ${arg}"
        VERSION_ARG="$arg"
        versions=$((versions + 1))
        ;;
    esac
  done

  [[ $versions -ne 0 ]] || usage_error "no version given."
  [[ $versions -eq 1 ]] || usage_error "give only one of X.Y.Z, --patch, --minor or --major."
}
