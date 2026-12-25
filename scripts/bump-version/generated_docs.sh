# Regenerates the generated docs, for scripts/bump-version.sh.
# Meant to be sourced, not run.
#
# Globals read:  SCRIPT_DIR
# Globals set:   none
# Functions used from other files: none

regenerate_docs() {
  "${SCRIPT_DIR}/generate_tags_table.sh"
  "${SCRIPT_DIR}/generate_entrypoint_migration_status.sh"
}
