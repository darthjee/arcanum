# shellcheck shell=bash
# The release branch name for scripts/release.sh: built and strictly parsed.
# Names read from GitHub are untrusted and only go through this parser.
# Meant to be sourced, not run.
#
# Globals read:  SEMVER_PATTERN (args.sh)
# Globals set:   none
# Functions used from other files: none

# release_branch_name <version>: prints the branch name for <version>.
release_branch_name() {
  printf 'release/%s\n' "$1"
}

# parse_release_branch <name>: prints the version when <name> is exactly
# release/X.Y.Z, and returns 1 otherwise.
parse_release_branch() {
  local regex="^release/${SEMVER_PATTERN}\$"
  [[ "$1" =~ $regex ]] || return 1
  printf '%s\n' "${1#release/}"
}
