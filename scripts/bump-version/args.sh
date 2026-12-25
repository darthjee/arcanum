# shellcheck shell=bash
# Globals set here are read by the other parts.
# shellcheck disable=SC2034
# Argument handling for scripts/bump-version.sh: usage and version validation.
# Meant to be sourced, not run.
#
# Globals read:  none
# Globals set:   SEMVER_REGEX (at source time), NEW_VERSION, NEXT_RELEASE
# Functions used from other files: none

# Strict X.Y.Z: no 'v' prefix, no leading zeros.
SEMVER_REGEX='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

print_usage() {
  echo "Usage: bump-version.sh <new-version>   (semver X.Y.Z, no 'v' prefix, no leading zeros)" >&2
}

# Takes the script's arguments: sets NEW_VERSION and NEXT_RELEASE (the patch
# after it), or exits 2 when there is not exactly one valid version.
parse_args() {
  if [[ $# -ne 1 ]]; then
    print_usage
    exit 2
  fi
  NEW_VERSION="$1"

  if ! [[ "$NEW_VERSION" =~ $SEMVER_REGEX ]]; then
    echo "Error: <new-version> must look like semver X.Y.Z, got: ${NEW_VERSION}" >&2
    print_usage
    exit 2
  fi

  NEXT_RELEASE="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.$((BASH_REMATCH[3] + 1))"
}
