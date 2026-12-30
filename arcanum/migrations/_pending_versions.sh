# shellcheck shell=bash
# Shared helper: computes which arcanum/migrations/repos/<version>/
# folders are pending, sorted ascending, under the three-pointer scheme
# (committed version + local-only version + global version — see
# docs/guides/arcanum-repo-version.md). Used by run.sh and
# select_version.sh so both agree on the same semver-aware (not
# lexicographic) comparison — e.g. 0.10.0 > 0.9.0 — and the same
# scope-vs-pointer gating.
#
# A version folder is pending if any axis still has unsatisfied work
# in it: it has at least one "repo"-scoped manifest entry and the
# committed version is strictly less than the folder, OR it has at
# least one "local"-scoped manifest entry and the local version is
# strictly less than the folder, OR it has at least one "global"-scoped
# manifest entry and the pointer of that entry is strictly less than the
# folder: the harness file's for "origin": "harness" (the default), the
# shared file's for "origin": "shared". Without a harness folder every
# "global" entry uses the shared pointer. This mirrors the single-loop, tri-gating design: a folder can
# be revisited by one clone for its local- or global-scoped entries
# alone, long after its repo-scoped entries were already satisfied (and
# shipped) via another clone's commit.
#
# This file is meant to be SOURCED, not executed directly. Requires the
# caller to set MIGRATIONS_SCRIPT_DIR to the migrations scripts' own
# directory (arcanum/migrations) before sourcing this file (it sources
# _manifest.sh itself, relative to MIGRATIONS_SCRIPT_DIR), and to have
# sourced arcanum/_lib/global_config.sh.
#
# Environment:
#   ARCANUM_MIGRATIONS_HARNESS_FOLDER  internal, "present" or "absent":
#       the harness folder decision of the current run, handed down the
#       runner chain so an entry creating the folder does not change the
#       pointer mid-run.

# shellcheck source=_manifest.sh
source "${MIGRATIONS_SCRIPT_DIR}/_manifest.sh"

# _version_gt <a> <b>
#   Exits 0 if semver <a> (X.Y.Z) is strictly greater than <b>, 1
#   otherwise. Field-by-field numeric comparison, not lexicographic.
_version_gt() {
  local a="$1" b="$2"
  local a1 a2 a3 b1 b2 b3
  IFS='.' read -r a1 a2 a3 <<<"$a"
  IFS='.' read -r b1 b2 b3 <<<"$b"
  (( a1 > b1 )) && return 0
  (( a1 < b1 )) && return 1
  (( a2 > b2 )) && return 0
  (( a2 < b2 )) && return 1
  (( a3 > b3 )) && return 0
  return 1
}

# _decide_harness_folder
#   Decides whether the harness folder is present (the harness location
#   resolves and is an existing directory) and exports the answer. Called
#   once, at the start of a run.
_decide_harness_folder() {
  local file
  file="$(_global_config_file)"
  ARCANUM_MIGRATIONS_HARNESS_FOLDER=absent
  [[ -n "$file" && -d "$(dirname "$file")" ]] && ARCANUM_MIGRATIONS_HARNESS_FOLDER=present
  export ARCANUM_MIGRATIONS_HARNESS_FOLDER
}

# _entry_pointer <origin>
#   Prints which pointer ("harness" or "shared") a "global" entry of
#   <origin> is satisfied by and advances.
_entry_pointer() {
  if [[ "$1" == "shared" || "${ARCANUM_MIGRATIONS_HARNESS_FOLDER:-}" == "absent" ]]; then
    echo shared
  else
    echo harness
  fi
}

# _validate_manifests
#   _manifest_validate over every shipped (semver) version folder.
_validate_manifests() {
  local dir rc=0
  for dir in "${MIGRATIONS_SCRIPT_DIR}"/repos/*/; do
    [[ "$(basename "$dir")" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
    _manifest_validate "$dir" || rc=1
  done
  return "$rc"
}

# _has_shared_entries
#   Exits 0 if any shipped (semver) version folder has a "shared" entry.
_has_shared_entries() {
  local dir
  for dir in "${MIGRATIONS_SCRIPT_DIR}"/repos/*/; do
    [[ "$(basename "$dir")" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
    _manifest_has_scope "$dir" global shared && return 0
  done
  return 1
}

# _pending_versions <committed_version> <local_version> <global_version> [<shared_version>]
#   Prints, one per line, every version folder name under
#   ${MIGRATIONS_SCRIPT_DIR}/repos/ whose manifest has at least one
#   "repo"-scoped entry beyond <committed_version>, at least one
#   "local"-scoped entry beyond <local_version>, or at least one
#   "global"-scoped entry beyond its pointer, sorted ascending.
#   <global_version> is the pointer "harness" entries use (the shared one
#   without a harness folder), <shared_version> the one "shared" entries
#   use (default 0.0.0).
#   Folder names that aren't valid semver (e.g. "next") are always
#   skipped — this is what excludes "next" without needing to name it
#   explicitly, now that it always carries a (possibly empty)
#   migrations.json.
_pending_versions() {
  local committed="$1" local_version="$2" global_version="$3"
  local shared_version="${4:-0.0.0}"

  local dir base
  for dir in "${MIGRATIONS_SCRIPT_DIR}"/repos/*/; do
    base="$(basename "$dir")"
    [[ "$base" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue

    if _manifest_has_scope "$dir" repo && _version_gt "$base" "$committed"; then
      echo "$base"
    elif _manifest_has_scope "$dir" local && _version_gt "$base" "$local_version"; then
      echo "$base"
    elif _manifest_has_scope "$dir" global harness && _version_gt "$base" "$global_version"; then
      echo "$base"
    elif _manifest_has_scope "$dir" global shared && _version_gt "$base" "$shared_version"; then
      echo "$base"
    fi
  done | sort -t. -k1,1n -k2,2n -k3,3n
}
