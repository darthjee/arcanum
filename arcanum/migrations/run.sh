#!/usr/bin/env bash
# Top-level per-repo migration runner entry point.
# Usage: run.sh [--repo <path>]
#        run.sh [--repo <path>] check
#        run.sh [--repo <path>] apply --all|--none|--select <version>
#
# --repo <path> is optional and may appear anywhere in the argument
# list (it's extracted before subcommand dispatch, so `run.sh --repo
# <path>`, `run.sh --repo <path> check`, and
# `run.sh apply --all --repo <path>` are all equivalent ways to pass
# it). Defaults to "." (today's cwd-relative behavior, unchanged, for
# backward-compatible direct terminal use). When given, it is
# validated (must exist and be a directory — a bad/malicious path
# fails fast with a clear error to stderr, exit 1, rather than
# silently misbehaving), then CONFIG_FILE/ERRORS_FILE resolve relative
# to it instead of cwd, and it is forwarded verbatim into every
# update_per_version.sh/select_version.sh call this script makes. The
# arcanum install location itself (SCRIPT_DIR, derived from
# BASH_SOURCE) is never affected by --repo — it always self-derives
# from wherever this script is physically installed.
#
# Reads three version pointers: the committed one, from the top-level
# .version field in .claude/configuration/arcanum-repo-config.json; the
# local-only one, from .claude/state/arcanum-config.json's
# .migrations.version; and the global, cross-project one, from
# ${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json's
# .migrations.version (via arcanum/_lib/global_config.sh). The global
# scope has a second pointer, in the shared file ~/.arcanum/config.json,
# for "origin": "shared" entries; when the harness folder is not an
# existing directory at the start of a run, every "global" entry uses the
# shared pointer instead. A manifest with an invalid "origin" is a hard
# error. If the
# committed or local one is absent, it's treated as 0.0.0 and warned
# about (all migrations gated by that axis will run — see
# docs/guides/arcanum-repo-version.md); the global one degrades the
# same way for *listing* purposes, but a "global"-scoped entry actually
# reached during apply hard-errors if the global location is
# unresolvable (see update_per_version.sh). If any pointer is present
# but not valid semver (X.Y.Z), hard-errors rather than guessing.
#
# Pending versions are the folders under arcanum/migrations/repos/
# whose manifest (migrations.json, or legacy glob discovery when
# absent) has at least one "repo"-scoped entry beyond the committed
# version, at least one "local"-scoped entry beyond the local version,
# or at least one "global"-scoped entry beyond the global version —
# compared numerically field-by-field (not lexicographically — e.g.
# 0.10.0 > 0.9.0), sorted ascending. See _pending_versions.sh and
# _manifest.sh for the exact three-pointer/scope gating.
#
# --- Form 1: `run.sh` (no subcommand) --- fully interactive, direct
# terminal use. Probes the TTY device ($ARCANUM_TTY_DEVICE, default
# /dev/tty) first; if it can't be opened (e.g. inside a Claude Code
# session), prints only machine-readable fallback data to stdout and
# exits 4 (see below). Otherwise prints the current version and pending
# list, then prompts (on the TTY) [A]ll/[N]one/[S]elect/[C]hat:
#   [A]ll     -> loops pending versions ascending, calling
#                update_per_version.sh <version> --no-confirm for each;
#                stops immediately if one exits 2 (halt).
#   [N]one    -> exits 0, untouched.
#   [S]elect  -> delegates to select_version.sh.
#   [C]hat    -> prints CHAT_CONTEXT= (empty — nothing selected yet)
#                and exits 3 immediately.
# If [A]ll or [S]elect propagates exit 3 ([C]hat requested deeper in
# the chain), it is re-propagated immediately (exit 3) instead of
# falling through to the error dump.
# If no pending versions: prints "Up to date (version <current>)." and
# exits 0 without touching the errors file (with or without a TTY).
# No TTY + pending versions -> stdout is exactly:
#   FALLBACK=chat
#   CURRENT=<committed version>
#   LOCAL=<local version>
#   GLOBAL=<global version>
#   SHARED=<shared version>  (only when a shipped manifest has a "shared" entry)
#   PENDING=<version>   (one line per pending version, ascending)
# and exit 4, without resetting the errors file, so the calling skill
# can ask All/None/Select/Chat in chat and apply the answer via Form 3.
# See docs/agents/architecture/per-repo-migrations.md#script-driven-interaction.
#
# --- Form 2: `run.sh check` --- non-interactive, for skill-mediated
# use. Only prints, never prompts/runs/touches the errors file:
#   Invalid semver -> error to stderr, exit 1.
#   Else           -> "CURRENT=<version>" then either
#                      "STATUS=up_to_date" or one "PENDING=<version>"
#                      line per pending version (ascending). Exit 0.
#                      "LOCAL=", "GLOBAL=" (the pointer "harness"
#                      entries use) and, only when a shipped manifest has
#                      a "shared" entry, "SHARED=" sit between the two.
#
# --- Form 3: `run.sh apply --all|--none|--select <version>` ---
# non-interactive execution, for skill-mediated use once the skill has
# already gotten the user's choice in chat:
#   --all              -> same as the interactive [A]ll path.
#   --none             -> no-op, exit 0.
#   --select <version> -> update_per_version.sh <version> --no-confirm
#                         (single version, no further prompting).
#
# Right before doing anything that could run a migration (forms 1 and
# 3, as soon as the pending list is known non-empty / --all or
# --select is chosen), .claude/state/arcanum-errors.json is reset to []
# (overwrite, lock-protected), once per invocation. At the end, its
# contents are printed if non-empty. Exit code contract for forms 1 and
# 3: 0 if the run completed without halting (even with skippable
# errors recorded), 1 if a halt (exit-2 propagation) occurred anywhere
# in the chain or on a usage/invalid-semver/invalid-path error or the
# TTY closing mid-prompt, 3 if [C]hat was chosen at any level in the
# chain (propagated verbatim, unlike halt — see
# CHAT_CONTEXT=<version>[/<file>] in the captured stdout), 4 (form 1
# only) if pending versions exist but no TTY could be opened
# (FALLBACK=chat, see above).
#
# Environment:
#   ARCANUM_TTY_DEVICE  TEST-ONLY override of the TTY device path (defaults to
#                       /dev/tty). Not a user-facing setting; specs point it at
#                       a nonexistent path to simulate "no TTY".

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC2034
# Read by _pending_versions.sh (sourced below), which sources
# _manifest.sh via this path and loops over "${MIGRATIONS_SCRIPT_DIR}"/repos/*/
MIGRATIONS_SCRIPT_DIR="$SCRIPT_DIR"

# Test-only override (see header); not a user-facing setting.
TTY_DEVICE="${ARCANUM_TTY_DEVICE:-/dev/tty}"

# shellcheck source=../_lib/repo_config.sh
source "${SCRIPT_DIR}/../_lib/repo_config.sh"
# shellcheck source=../_lib/global_config.sh
source "${SCRIPT_DIR}/../_lib/global_config.sh"
# shellcheck source=../_lib/lock.sh
source "${SCRIPT_DIR}/../_lib/lock.sh"
# shellcheck source=_pending_versions.sh
source "${SCRIPT_DIR}/_pending_versions.sh"

# Extract an optional --repo <path> from anywhere in the argument
# list, leaving the rest (subcommand + its own args) untouched in "$@".
REPO_PATH="."
ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo)
      REPO_PATH="${2:?Usage: $0 [--repo <path>] [check|apply --all|--none|--select <version>]}"
      shift 2
      ;;
    *)
      ARGS+=("$1")
      shift
      ;;
  esac
done
set -- "${ARGS[@]+"${ARGS[@]}"}"

if [[ ! -d "$REPO_PATH" ]]; then
  echo "Error: --repo path '${REPO_PATH}' does not exist or is not a directory." >&2
  exit 1
fi

CONFIG_FILE="${REPO_PATH}/.claude/configuration/arcanum-repo-config.json"
LOCAL_CONFIG_FILE="${REPO_PATH}/.claude/state/arcanum-config.json"
ERRORS_FILE="${REPO_PATH}/.claude/state/arcanum-errors.json"

# _resolve_current_version
#   Prints the resolved committed version (0.0.0 + stderr warning if
#   absent) on stdout and returns 0, or prints an error to stderr and
#   returns 1 if the recorded version isn't valid semver.
_resolve_current_version() {
  local v
  v="$(repo_config_get_version "$CONFIG_FILE")"
  if [[ -z "$v" ]]; then
    echo "Warning: no version found in ${CONFIG_FILE} — treating as 0.0.0, all migrations will run. See docs/guides/arcanum-repo-version.md." >&2
    echo "0.0.0"
    return 0
  fi
  if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Error: version '${v}' is not valid semver." >&2
    return 1
  fi
  echo "$v"
}

# _resolve_current_local_version
#   Same as _resolve_current_version, but for the local-only pointer
#   (.claude/state/arcanum-config.json's .migrations.version).
_resolve_current_local_version() {
  local v
  v="$(repo_config_get_version "$LOCAL_CONFIG_FILE" migrations)"
  if [[ -z "$v" ]]; then
    echo "Warning: no local version found in ${LOCAL_CONFIG_FILE} (.migrations.version) — treating as 0.0.0, all local-scoped migrations will run. See docs/guides/arcanum-repo-version.md." >&2
    echo "0.0.0"
    return 0
  fi
  if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Error: local version '${v}' is not valid semver." >&2
    return 1
  fi
  echo "$v"
}

# _resolve_current_global_version <harness|shared>
#   Same shape as _resolve_current_version/_resolve_current_local_version,
#   but for one of the global, cross-project pointers
#   (.migrations.version in the harness or shared global config file, via
#   global_config_get_version). An unresolvable global location is not
#   itself an error here — it falls back to 0.0.0 with a warning, same as
#   an absent value, so pending-version *listing* never crashes; any
#   "global"-scoped entry actually reached during apply hard-errors on
#   its own, in update_per_version.sh, if the location is still
#   unresolvable at that point.
_resolve_current_global_version() {
  local v label="global"
  [[ "$1" == "shared" ]] && label="shared global"
  v="$(global_config_get_version "$REPO_PATH" "$1")"
  if [[ -z "$v" ]]; then
    echo "Warning: no ${label} version found — treating as 0.0.0 for pending-version listing; any \"global\"-scoped entries reached during apply will hard-error until the global config location is resolvable. See docs/guides/arcanum-repo-version.md." >&2
    echo "0.0.0"
    return 0
  fi
  if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Error: ${label} version '${v}' is not valid semver." >&2
    return 1
  fi
  echo "$v"
}

# _resolve_global_pointers
#   Sets GLOBAL_CURRENT (the pointer "harness" entries use),
#   SHARED_CURRENT (the one "shared" entries use) and HAS_SHARED. The
#   shared pointer is only read when something depends on it. Returns 1
#   on an invalid version.
_resolve_global_pointers() {
  local pointer
  pointer="$(_entry_pointer harness)"
  HAS_SHARED=false
  _has_shared_entries && HAS_SHARED=true
  GLOBAL_CURRENT="$(_resolve_current_global_version "$pointer")" || return 1
  SHARED_CURRENT="$GLOBAL_CURRENT"
  if [[ "$pointer" == "harness" ]]; then
    SHARED_CURRENT="0.0.0"
    if [[ "$HAS_SHARED" == true ]]; then
      SHARED_CURRENT="$(_resolve_current_global_version shared)" || return 1
    fi
  fi
}

# _up_to_date_message <current_version> <current_local_version>
_up_to_date_message() {
  local shared=""
  [[ "$HAS_SHARED" == true ]] && shared=", shared version ${SHARED_CURRENT}"
  echo "Up to date (repo version ${1}, local version ${2}, global version ${GLOBAL_CURRENT}${shared})."
}

_reset_errors_file() {
  mkdir -p "$(dirname "$ERRORS_FILE")"
  # shellcheck disable=SC2034
  # Read by _acquire_lock/_release_lock (lock.sh, sourced above), called
  # later in this function
  LOCK_FILE="${ERRORS_FILE}.lock"
  _acquire_lock
  echo "[]" > "$ERRORS_FILE"
  _release_lock
}

_print_errors() {
  if [[ -s "$ERRORS_FILE" ]] && [[ "$(jq -c '.' "$ERRORS_FILE" 2>/dev/null)" != "[]" ]]; then
    echo "Errors encountered during migration:"
    jq -r '.[] | "  [\(.version)] \(.file) (skippable=\(.skippable)): \(.message)"' "$ERRORS_FILE"
  fi
}

# _pending_list <current_version> <current_local_version>
#   Fills the PENDING array from _pending_versions, with the pointers
#   _resolve_global_pointers set.
_pending_list() {
  PENDING=()
  while IFS= read -r v; do
    [[ -n "$v" ]] && PENDING+=("$v")
  done < <(_pending_versions "$1" "$2" "$GLOBAL_CURRENT" "$SHARED_CURRENT")
}

# _run_all <version...>
#   Loops update_per_version.sh --no-confirm over each given version,
#   stopping immediately on a halt or a chat request. Returns 2 on
#   halt, 3 on [C]hat, 0 otherwise.
_run_all() {
  local rc=0 v
  for v in "$@"; do
    "${SCRIPT_DIR}/update_per_version.sh" "$v" --no-confirm --repo "$REPO_PATH" || rc=$?
    [[ "$rc" -eq 2 ]] && return 2
    [[ "$rc" -eq 3 ]] && return 3
  done
  return 0
}

# _print_version_data <current> <local>
#   Prints the CURRENT=/LOCAL=/GLOBAL= lines (and SHARED= when a shipped
#   manifest has a "shared" entry) followed by one PENDING=
#   line per entry of the PENDING array (ascending), or
#   STATUS=up_to_date when it's empty. Shared by `check` and the
#   interactive form's no-TTY fallback so both emit identical lines.
_print_version_data() {
  echo "CURRENT=${1}"
  echo "LOCAL=${2}"
  echo "GLOBAL=${GLOBAL_CURRENT}"
  if [[ "$HAS_SHARED" == true ]]; then
    echo "SHARED=${SHARED_CURRENT}"
  fi
  if [[ ${#PENDING[@]} -eq 0 ]]; then
    echo "STATUS=up_to_date"
  else
    local v
    for v in "${PENDING[@]}"; do
      echo "PENDING=${v}"
    done
  fi
}

cmd_check() {
  local current local_current
  current="$(_resolve_current_version)" || exit 1
  local_current="$(_resolve_current_local_version)" || exit 1
  _resolve_global_pointers || exit 1

  _pending_list "$current" "$local_current"

  _print_version_data "$current" "$local_current"
  exit 0
}

cmd_apply() {
  local mode="${1:-}"

  case "$mode" in
    --all)
      local current local_current
      current="$(_resolve_current_version)" || exit 1
      local_current="$(_resolve_current_local_version)" || exit 1
      _resolve_global_pointers || exit 1
      _pending_list "$current" "$local_current"

      if [[ ${#PENDING[@]} -eq 0 ]]; then
        _up_to_date_message "$current" "$local_current"
        exit 0
      fi

      _reset_errors_file
      local rc=0
      _run_all "${PENDING[@]}" || rc=$?
      _print_errors
      [[ "$rc" -eq 2 ]] && exit 1
      exit 0
      ;;
    --none)
      exit 0
      ;;
    --select)
      local version="${2:?Usage: $0 apply --select <version>}"
      _reset_errors_file
      local rc=0
      "${SCRIPT_DIR}/update_per_version.sh" "$version" --no-confirm --repo "$REPO_PATH" || rc=$?
      _print_errors
      [[ "$rc" -eq 2 ]] && exit 1
      exit 0
      ;;
    *)
      echo "Usage: $0 apply --all|--none|--select <version>" >&2
      exit 1
      ;;
  esac
}

cmd_interactive() {
  local current local_current
  current="$(_resolve_current_version)" || exit 1
  local_current="$(_resolve_current_local_version)" || exit 1
  _resolve_global_pointers || exit 1
  _pending_list "$current" "$local_current"

  if [[ ${#PENDING[@]} -eq 0 ]]; then
    _up_to_date_message "$current" "$local_current"
    exit 0
  fi

  # Probe the TTY before touching anything: without one, hand the
  # choice back to the calling skill (exit 4) instead of failing.
  if ! ( exec 3< "$TTY_DEVICE" ) 2>/dev/null; then
    echo "FALLBACK=chat"
    _print_version_data "$current" "$local_current"
    exit 4
  fi

  _reset_errors_file

  echo "Current version: ${current}"
  echo "Local version: ${local_current}"
  echo "Global version: ${GLOBAL_CURRENT}"
  if [[ "$HAS_SHARED" == true ]]; then
    echo "Shared version: ${SHARED_CURRENT}"
  fi
  echo "Pending versions:"
  local v
  for v in "${PENDING[@]}"; do
    echo "  $v"
  done

  printf '[A]ll/[N]one/[S]elect/[C]hat: '
  local choice=""
  if ! read -r choice < "$TTY_DEVICE"; then
    echo "Error: the terminal (${TTY_DEVICE}) closed before a choice was read." >&2
    exit 1
  fi

  local rc=0
  case "$choice" in
    [Aa]*)
      _run_all "${PENDING[@]}" || rc=$?
      ;;
    [Ss]*)
      "${SCRIPT_DIR}/select_version.sh" --repo "$REPO_PATH" || rc=$?
      ;;
    [Cc]*)
      echo "CHAT_CONTEXT="
      exit 3
      ;;
    *)
      rc=0
      ;;
  esac

  [[ "$rc" -eq 3 ]] && exit 3

  _print_errors
  [[ "$rc" -eq 2 ]] && exit 1
  exit 0
}

# Both hold for the whole run, whichever form follows.
_validate_manifests || exit 1
_decide_harness_folder

case "${1:-}" in
  check)
    cmd_check
    ;;
  apply)
    shift
    cmd_apply "$@"
    ;;
  "")
    cmd_interactive
    ;;
  *)
    echo "Usage: $0 [--repo <path>] [check|apply --all|--none|--select <version>]" >&2
    exit 1
    ;;
esac
