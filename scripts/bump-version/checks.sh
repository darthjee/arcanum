# shellcheck shell=bash
# No-op detection and pre-write checks for scripts/bump-version.sh: everything
# that must hold before the first file is modified.
# Meant to be sourced, not run.
#
# Globals read:  NEW_VERSION, NEXT_RELEASE, VERSION_FILE, CLI_PACKAGE_FILE,
#                BOOTSTRAP_FILE, README_FILE, REPO_SLUG, NEXT_MIGRATIONS_DIR,
#                VERSION_MIGRATIONS_DIR, SEMVER_REGEX (args.sh),
#                BOOTSTRAP_VERSION_PATTERN, README_CURRENT_PATTERN,
#                README_NEXT_PATTERN (version_files.sh)
# Globals set:   CURRENT_VERSION, CLI_VERSION
# Functions used from other files:
#   check_stale_migration_references (migrations.sh)

REQUIRED_TOOLS="jq git find grep sed awk tac mktemp"

fail_check() {
  echo "Error: $*" >&2
  exit 1
}

check_required_tools() {
  local tool missing=""
  for tool in $REQUIRED_TOOLS; do
    command -v "$tool" >/dev/null 2>&1 || missing="${missing} ${tool}"
  done
  [[ -z "$missing" ]] || fail_check "required tool(s) not found:${missing}"
}

# Fails unless <file> has a line matching the ERE <pattern>.
require_line() {
  local file="$1" pattern="$2" label="$3"
  grep -qE "$pattern" "$file" 2>/dev/null || fail_check "${file} has no ${label} line to replace."
}

# Checks the files to be rewritten are in a state the bump understands.
check_current_state() {
  [[ -f "$VERSION_FILE" ]] || fail_check "${VERSION_FILE} is missing."
  CURRENT_VERSION="$(cat "$VERSION_FILE")"
  [[ "$CURRENT_VERSION" =~ $SEMVER_REGEX ]] \
    || fail_check "current version in ${VERSION_FILE} is not valid semver: ${CURRENT_VERSION}"

  [[ -f "$CLI_PACKAGE_FILE" ]] \
    || fail_check "${CLI_PACKAGE_FILE} is missing — its version must stay in lockstep with arcanum.version."
  CLI_VERSION="$(jq -r 'if (.version | type) == "string" then .version else empty end' "$CLI_PACKAGE_FILE" 2>/dev/null)" \
    || fail_check "${CLI_PACKAGE_FILE} is not valid JSON."
  [[ -n "$CLI_VERSION" ]] || fail_check "${CLI_PACKAGE_FILE} is not valid JSON with a \"version\" field."

  require_line "$BOOTSTRAP_FILE" "$BOOTSTRAP_VERSION_PATTERN" 'DEFAULT_VERSION="..."'
  require_line "$README_FILE" "$README_CURRENT_PATTERN" '"Current Version"'
  require_line "$README_FILE" "$README_NEXT_PATTERN" '"Next Release"'
}

# Succeeds when every match of <pattern> in <file> is exactly <expected>.
all_matches_equal() {
  local file="$1" pattern="$2" expected="$3"
  [[ "$(grep -oE "$pattern" "$file" | sort -u)" == "$expected" ]]
}

# When arcanum.version already shows NEW_VERSION: exits 0 if every other file
# agrees (nothing to do), or 1 naming the ones that don't.
check_second_run() {
  [[ "$CURRENT_VERSION" == "$NEW_VERSION" ]] || return 0

  local url="https://github.com/${REPO_SLUG}"
  local differing=()
  [[ "$CLI_VERSION" == "$NEW_VERSION" ]] || differing+=("$CLI_PACKAGE_FILE")
  all_matches_equal "$BOOTSTRAP_FILE" "$BOOTSTRAP_VERSION_PATTERN" "DEFAULT_VERSION=\"${NEW_VERSION}\"" \
    || differing+=("${BOOTSTRAP_FILE} (DEFAULT_VERSION)")
  all_matches_equal "$README_FILE" "$README_CURRENT_PATTERN" \
    "**Current Version:** [${NEW_VERSION}](${url}/releases/tag/${NEW_VERSION})" \
    || differing+=("${README_FILE} (Current Version line)")
  all_matches_equal "$README_FILE" "$README_NEXT_PATTERN" \
    "**Next Release:** [${NEXT_RELEASE}](${url}/compare/${NEW_VERSION}...main)" \
    || differing+=("${README_FILE} (Next Release line)")

  if [[ ${#differing[@]} -eq 0 ]]; then
    echo "Nothing to do: already at version ${NEW_VERSION}."
    exit 0
  fi

  echo "Error: half-bumped tree — ${VERSION_FILE} is at ${NEW_VERSION}, but these do not agree (restore with git):" >&2
  printf '%s\n' "${differing[@]}" >&2
  exit 1
}

# Succeeds when semver <a> is lower than semver <b>, comparing numerically.
is_lower_version() {
  local a b i
  IFS=. read -r -a a <<< "$1"
  IFS=. read -r -a b <<< "$2"
  for i in 0 1 2; do
    ((a[i] < b[i])) && return 0
    ((a[i] > b[i])) && return 1
  done
  return 1
}

# The checks that only apply when there is a bump to do.
check_bump_preconditions() {
  ! is_lower_version "$NEW_VERSION" "$CURRENT_VERSION" \
    || fail_check "version ${NEW_VERSION} is lower than the current ${CURRENT_VERSION}."

  [[ -d "$NEXT_MIGRATIONS_DIR" ]] \
    || fail_check "${NEXT_MIGRATIONS_DIR} is missing — expected it to always exist."
  local manifest="${NEXT_MIGRATIONS_DIR}/migrations.json"
  if [[ -f "$manifest" ]]; then
    jq -s -e 'length == 1' "$manifest" >/dev/null 2>&1 || fail_check "${manifest} is not valid JSON."
  fi
  [[ ! -e "$VERSION_MIGRATIONS_DIR" ]] \
    || fail_check "${VERSION_MIGRATIONS_DIR} already exists — refusing to overwrite."

  check_stale_migration_references
}
