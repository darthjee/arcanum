# Pre-write checks for scripts/bump-version.sh: everything that must hold
# before the first file is modified.
# Meant to be sourced, not run.
#
# Globals read:  VERSION_MIGRATIONS_DIR, NEXT_MIGRATIONS_DIR, CLI_PACKAGE_FILE
# Globals set:   none
# Functions used from other files:
#   check_stale_migration_references (migrations.sh)

# Exits 1, leaving the tree untouched, when any check fails.
run_prewrite_checks() {
  if [[ -d "$VERSION_MIGRATIONS_DIR" ]]; then
    echo "Error: ${VERSION_MIGRATIONS_DIR} already exists — refusing to overwrite." >&2
    exit 1
  fi
  if [[ ! -d "$NEXT_MIGRATIONS_DIR" ]]; then
    echo "Error: ${NEXT_MIGRATIONS_DIR} is missing — expected it to always exist." >&2
    exit 1
  fi
  if [[ ! -f "$CLI_PACKAGE_FILE" ]]; then
    echo "Error: ${CLI_PACKAGE_FILE} is missing — its version must stay in lockstep with arcanum.version." >&2
    exit 1
  fi
  check_stale_migration_references
}
