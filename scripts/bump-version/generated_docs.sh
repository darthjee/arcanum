# shellcheck shell=bash
# Generated docs for scripts/bump-version.sh: runs the generators into
# temporary files before anything is written, and installs them later.
# Meant to be sourced, not run.
#
# Globals read:  SCRIPT_DIR, TAGS_TABLE_FILE, MIGRATION_STATUS_FILE
# Globals set:   GENERATED_DIR
# Functions used from other files: none

# Runs <script> with <env var>=<output>; exits 1 if it fails or writes nothing.
run_generator() {
  local script="$1" variable="$2" output="$3"
  if ! env "${variable}=${output}" "${SCRIPT_DIR}/${script}" >/dev/null || [[ ! -s "$output" ]]; then
    echo "Error: ${script} failed — nothing was written." >&2
    exit 1
  fi
}

# Generates both docs into a temporary folder, removed when the script exits.
generate_docs() {
  GENERATED_DIR="$(mktemp -d)"
  trap 'rm -rf "$GENERATED_DIR"' EXIT
  run_generator generate_tags_table.sh TAGS_TABLE_OUTPUT "${GENERATED_DIR}/tags.md"
  run_generator generate_entrypoint_migration_status.sh MIGRATION_STATUS_OUTPUT "${GENERATED_DIR}/status.md"
}

# `cat >` rather than `mv`, so the tracked files keep their mode.
install_generated_docs() {
  mkdir -p "$(dirname "$TAGS_TABLE_FILE")" "$(dirname "$MIGRATION_STATUS_FILE")"
  cat "${GENERATED_DIR}/tags.md" > "$TAGS_TABLE_FILE"
  cat "${GENERATED_DIR}/status.md" > "$MIGRATION_STATUS_FILE"
}
