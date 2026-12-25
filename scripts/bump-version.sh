#!/usr/bin/env bash
# Bump arcanum's version.
# Usage: bump-version.sh <new-version>
#
# <new-version> is required and must be strict semver X.Y.Z (no 'v' prefix, no
# leading zeros), not lower than the current arcanum.version.
#
# Updates arcanum.version at the repo root, the "version" field of
# cli/package.json (kept in lockstep with arcanum.version), the baked-in
# default version constant inside arcanum/install/bootstrap.sh
# (DEFAULT_VERSION), and the "Current Version" / "Next Release" lines in
# README.md. Also rolls arcanum/migrations/repos/next/ (pending, unreleased
# per-repo migrations) into arcanum/migrations/repos/<new-version>/, and
# recreates an empty next/ (with a migrations.json containing []) in its
# place, so a migration always ships in the same release as the change it
# belongs to. Also regenerates docs/agents/tag-mutations.md
# (scripts/generate_tags_table.sh, default non-interactive mode) and
# docs/agents/architecture/entrypoint-migration-status.md
# (scripts/generate_entrypoint_migration_status.sh), so both self-heal at
# every release even if nobody ran them manually mid-cycle.
# Does NOT commit or tag anything — that remains a separate, manual (or
# future) step.
#
# Second run: when arcanum.version already equals <new-version> and
# cli/package.json, DEFAULT_VERSION and both README lines agree, there is
# nothing to do: the script exits 0 and writes nothing (no doc regeneration,
# and migrations added to next/ since stay there). If only some agree, it
# names the ones that differ and exits 1; it does not repair a half-bumped
# tree (restore it with git).
#
# Checks, all before the first write: required tools (jq, git, find, grep,
# sed, awk, tac, mktemp); arcanum.version is valid semver and not higher than
# <new-version>; cli/package.json is valid JSON with a "version";
# bootstrap.sh and README.md hold the lines to be replaced; next/ exists, its
# migrations.json (if present) is valid JSON, and <new-version>/ does not
# exist; no stale migration reference. Both generators then run into temporary
# files, so a generator failure also leaves the tree untouched.
# arcanum.version is written last. There is no rollback for a failure during
# the write phase itself.
#
# Exit codes: 0 bumped, or nothing to do; 1 a check, generator or write
# failed; 2 usage error (no argument, more than one, or not a valid version).
#
# Migration references: a "migration reference" is the literal text
# repos/next/NNN, where NNN is exactly three digits followed by a non-digit
# or end of line (ERE: repos/next/[0-9]{3}([^0-9]|$)). References are
# scanned in core/spec/**, docs/** and README.md, excluding
# docs/agents/issues/**, docs/agents/plans/** and any node_modules/
# (scripts/ and arcanum/ are never scanned).
#   - Guard: before anything is written, every in-scope reference must
#     point at a file that exists in arcanum/migrations/repos/next/
#     (NNN.*). Any stale reference is printed as "<path>:<line>: <match>"
#     on stderr and the script exits 1, leaving the tree untouched.
#   - Rewrite: when next/ is actually moved into <new-version>/, every
#     in-scope reference to a moved NNN is rewritten from repos/next/NNN to
#     repos/<new-version>/NNN. Only moved ids are rewritten.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

VERSION_FILE="${REPO_ROOT}/arcanum.version"
CLI_PACKAGE_FILE="${REPO_ROOT}/cli/package.json"
BOOTSTRAP_FILE="${REPO_ROOT}/arcanum/install/bootstrap.sh"
README_FILE="${REPO_ROOT}/README.md"
TAGS_TABLE_FILE="${REPO_ROOT}/docs/agents/tag-mutations.md"
MIGRATION_STATUS_FILE="${REPO_ROOT}/docs/agents/architecture/entrypoint-migration-status.md"
MIGRATIONS_REPOS_DIR="${REPO_ROOT}/arcanum/migrations/repos"
REPO_SLUG="darthjee/arcanum"

NEXT_MIGRATIONS_DIR="${MIGRATIONS_REPOS_DIR}/next"
MIGRATION_REF_REGEX='repos/next/[0-9]{3}([^0-9]|$)'

# shellcheck source=scripts/bump-version/args.sh
source "${SCRIPT_DIR}/bump-version/args.sh"
# shellcheck source=scripts/bump-version/checks.sh
source "${SCRIPT_DIR}/bump-version/checks.sh"
# shellcheck source=scripts/bump-version/version_files.sh
source "${SCRIPT_DIR}/bump-version/version_files.sh"
# shellcheck source=scripts/bump-version/generated_docs.sh
source "${SCRIPT_DIR}/bump-version/generated_docs.sh"
# shellcheck source=scripts/bump-version/migrations.sh
source "${SCRIPT_DIR}/bump-version/migrations.sh"

main() {
  parse_args "$@"
  VERSION_MIGRATIONS_DIR="${MIGRATIONS_REPOS_DIR}/${NEW_VERSION}"

  check_required_tools
  check_current_state
  check_second_run
  check_bump_preconditions
  generate_docs

  # Write phase; arcanum.version goes last.
  write_cli_package_version
  write_bootstrap_default_version
  write_readme_versions
  install_generated_docs
  roll_over_migrations
  write_version_file

  echo "New version:  ${NEW_VERSION}"
  echo "Next release: ${NEXT_RELEASE}"
  echo "Updated ${VERSION_FILE}, ${CLI_PACKAGE_FILE}, ${BOOTSTRAP_FILE}, ${README_FILE}, docs/agents/tag-mutations.md, and docs/agents/architecture/entrypoint-migration-status.md."
}

{ main "$@"; exit; }
