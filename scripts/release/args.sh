# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Usage, the error helper and argument handling for scripts/release.sh.
# Meant to be sourced, not run.
#
# Globals read:  PR_URL (pr.sh, resume.sh or resume_merged.sh; optional),
#                MANUAL_HINT (merge.sh, resume.sh or resume_merged.sh; optional)
# Globals set:   SEMVER_PATTERN, SEMVER_REGEX and SHA_REGEX (at source time),
#                VERSION_ARG, BUMP_KIND, ASSUME_YES, DRY_RUN, MANUAL_HINT
# Functions used from other files: none

# Strict X.Y.Z: no 'v' prefix, no leading zeros.
SEMVER_PATTERN='(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)'
SEMVER_REGEX="^${SEMVER_PATTERN}\$"
# A full commit SHA, as read from git or GitHub.
SHA_REGEX='^[0-9a-f]{40}$'

print_usage() {
  cat <<'USAGE'
Usage: release.sh <X.Y.Z | --patch | --minor | --major> [--yes] [--dry-run] [--help]

Releases from origin/main: creates release/<version>, bumps the version,
commits, pushes, opens the PR, waits for CI, squash merges it, waits for CI on
main and pushes the tag, which publishes. It asks before the merge and before
the tag; only y or yes continues.

  X.Y.Z      the version to release (strict semver, no 'v', no leading zeros)
  --patch    next patch of arcanum.version on origin/main
  --minor    next minor
  --major    next major
  --yes      skip both confirmations, INCLUDING the one before the tag is
             pushed, which publishes the release
  --dry-run  create and commit the release branch locally; no push, no PR
  --help     show this help

Environment: RELEASE_POLL_INTERVAL (seconds, default 30) and
RELEASE_POLL_TIMEOUT (seconds, default 1800).

Exit codes: 0 tag pushed or successful dry run, 1 general error or a declined
confirmation, 2 bad arguments, 3 CI failed, 4 conflicts, 5 cannot merge or
timed out.

When a run stops with the release PR open, run it again with the same version to
resume it, from waiting for CI on. It resumes only while the PR's branch is the
single bump commit on top of origin/main.

When the release PR is merged but the version on origin/main has no tag, run
release.sh with that version (X.Y.Z only; --patch, --minor and --major refuse):
it waits for CI on the merge commit, asks for confirmation and tags it, even if
main has moved on since. This comes before an open release PR. It refuses when a
higher tag exists or main moved during the merge, and a red CI on the merge
commit has to be handled manually.

--dry-run cannot resume. See docs/agents/release-runbook.md to finish by hand.
USAGE
}

# fail <exit code> <message>: reports on stderr, with the PR URL once there is
# a PR and MANUAL_HINT (how to finish by hand) once it is set, and exits.
fail() {
  local code="$1"
  shift
  echo "Error: $*" >&2
  if [[ -n "${PR_URL:-}" ]]; then
    echo "Pull request: ${PR_URL}" >&2
  fi
  if [[ -n "${MANUAL_HINT:-}" ]]; then
    printf '%s\n' "$MANUAL_HINT" >&2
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
  MANUAL_HINT=""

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
