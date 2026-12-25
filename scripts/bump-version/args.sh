# Argument handling for scripts/bump-version.sh.
# Meant to be sourced, not run.
#
# Globals read:  VERSION_FILE
# Globals set:   NEW_VERSION, NEXT_RELEASE
# Functions used from other files: none

# Sets NEW_VERSION from the argument (default: a patch bump of the version in
# VERSION_FILE) and NEXT_RELEASE to the patch after it.
parse_args() {
  NEW_VERSION="${1:-}"

  if [[ -z "$NEW_VERSION" ]]; then
    local current
    current="$(cat "$VERSION_FILE")"
    if ! [[ "$current" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
      echo "Error: current version in ${VERSION_FILE} is not valid semver: ${current}" >&2
      exit 1
    fi
    NEW_VERSION="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.$((BASH_REMATCH[3] + 1))"
  fi

  if ! [[ "$NEW_VERSION" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)$ ]]; then
    echo "Error: <new-version> must look like semver X.Y.Z (no 'v' prefix), got: ${NEW_VERSION}" >&2
    exit 1
  fi

  NEXT_RELEASE="${BASH_REMATCH[1]}.${BASH_REMATCH[2]}.$((BASH_REMATCH[3] + 1))"
}
