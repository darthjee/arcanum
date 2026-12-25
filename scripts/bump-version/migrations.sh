# shellcheck shell=bash
# Per-repo migrations for scripts/bump-version.sh: the next/ roll-over, the
# stale-reference guard and the reference rewrite.
# Meant to be sourced, not run.
#
# Globals read:  REPO_ROOT, README_FILE, NEW_VERSION, NEXT_MIGRATIONS_DIR,
#                VERSION_MIGRATIONS_DIR, MIGRATION_REF_REGEX
# Globals set:   none
# Functions used from other files: none

# Prints, NUL-separated, every in-scope file that may hold migration
# references: core/spec/**, docs/**, README.md, minus docs/agents/issues/**,
# docs/agents/plans/** and any node_modules/. Missing roots are skipped.
list_reference_scope_files() {
  local roots=()
  local root
  for root in "${REPO_ROOT}/core/spec" "${REPO_ROOT}/docs" "$README_FILE"; do
    [[ -e "$root" ]] && roots+=("$root")
  done
  [[ ${#roots[@]} -gt 0 ]] || return 0
  find "${roots[@]}" \
    \( -path "${REPO_ROOT}/docs/agents/issues" \
       -o -path "${REPO_ROOT}/docs/agents/plans" \
       -o -name node_modules \) -prune \
    -o -type f -print0
}

# Aborts (exit 1) when any in-scope reference names an NNN with no NNN.*
# file in next/. Runs before anything is written.
check_stale_migration_references() {
  local stale=()
  local file hit line match id
  while IFS= read -r -d '' file; do
    while IFS= read -r hit; do
      [[ -n "$hit" ]] || continue
      line="${hit%%:*}"
      match="${hit#*:}"
      match="${match:0:14}"
      id="${match:11:3}"
      if ! compgen -G "${NEXT_MIGRATIONS_DIR}/${id}.*" >/dev/null; then
        stale+=("${file#"${REPO_ROOT}/"}:${line}: ${match}")
      fi
    done < <(grep -noE "$MIGRATION_REF_REGEX" "$file" || true)
  done < <(list_reference_scope_files)

  if [[ ${#stale[@]} -gt 0 ]]; then
    echo "Error: stale arcanum/migrations/repos/next/NNN references — fix them before bumping:" >&2
    printf '%s\n' "${stale[@]}" >&2
    exit 1
  fi
}

# Rewrites repos/next/NNN -> repos/<new-version>/NNN in every in-scope file,
# only for the NNN ids that were moved into VERSION_MIGRATIONS_DIR.
rewrite_moved_migration_references() {
  local ids=()
  local id file count=0
  while IFS= read -r id; do
    ids+=("$id")
  done < <(find "$VERSION_MIGRATIONS_DIR" -maxdepth 1 -type f ! -name migrations.json -exec basename {} \; \
    | grep -oE '^[0-9]{3}\.' | cut -c1-3 | sort -u)
  [[ ${#ids[@]} -gt 0 ]] || return 0

  local files=()
  while IFS= read -r -d '' file; do
    grep -qE "$MIGRATION_REF_REGEX" "$file" && files+=("$file")
  done < <(list_reference_scope_files)

  for file in ${files[@]+"${files[@]}"}; do
    for id in "${ids[@]}"; do
      sed -i.bak -E "s#repos/next/${id}([^0-9]|\$)#repos/${NEW_VERSION}/${id}\1#g" "$file"
      rm -f "${file}.bak"
    done
    count=$((count + 1))
  done
  echo "Rewrote repos/next/NNN references in ${count} file(s)."
}

is_migrations_dir_empty() {
  local dir="$1"
  local manifest="${dir}/migrations.json"
  [[ ! -f "$manifest" ]] || [[ "$(jq -c '.' "$manifest" 2>/dev/null)" == "[]" ]]
}

# Moves next/ into <new-version>/ and recreates an empty next/, unless there
# are no pending migrations.
roll_over_migrations() {
  if is_migrations_dir_empty "$NEXT_MIGRATIONS_DIR"; then
    # defensive: keep migrations.json present even if it was missing
    [[ -f "${NEXT_MIGRATIONS_DIR}/migrations.json" ]] || echo "[]" > "${NEXT_MIGRATIONS_DIR}/migrations.json"
    echo "No pending migrations in ${NEXT_MIGRATIONS_DIR} — skipping rename."
  else
    mv "$NEXT_MIGRATIONS_DIR" "$VERSION_MIGRATIONS_DIR"
    mkdir -p "$NEXT_MIGRATIONS_DIR"
    echo "[]" > "${NEXT_MIGRATIONS_DIR}/migrations.json"
    echo "Moved ${NEXT_MIGRATIONS_DIR} -> ${VERSION_MIGRATIONS_DIR} and recreated an empty ${NEXT_MIGRATIONS_DIR}."
    rewrite_moved_migration_references
  fi
}
