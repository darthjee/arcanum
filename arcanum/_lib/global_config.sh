# shellcheck shell=bash
# Global, cross-project, per-Claude-Code-account/profile configuration
# helpers — the third and outermost tier in arcanum's config resolution
# chain (local repo state -> repo config -> global user config ->
# hardcoded default; see arcanum/_lib/config_chain.sh).
#
# Two files make up this tier:
#   harness file  ${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json;
#                 unresolved when CLAUDE_CONFIG_DIR and HOME are both
#                 unset or empty.
#   shared file   $HOME/.arcanum/config.json; unresolved when HOME is
#                 unset or empty. Never created by a read.
# Inside a container (ARCANUM_IN_DOCKER=1) the harness directory is
# CLAUDE_CONFIG_DIR only, the shared file is
# $ARCANUM_HOST_HOME/.arcanum/config.json (never the container's
# synthetic HOME), and both files are read-only: every write below is
# refused with a warning. Outside a container ARCANUM_HOST_HOME is
# ignored.
# Reads take each key from the harness file when it defines it (holds a
# non-null value at the full key path), else from the shared file;
# values are never merged across the two. A write updates the harness
# file when it defines the key and the shared file otherwise (see
# global_config_write). Each file carries its own version pointer
# (.migrations.version), never resolved through that key-by-key chain.
#
# The harness directory follows the same env var Claude Code itself uses to relocate its own config
# directory for multi-account setups, falling back to Claude Code's own
# documented default (~/.claude) when unset. Bare filename, no
# subfolder — reuses the exact same base name as the repo-local file
# (.claude/state/arcanum-config.json). Not repo-scoped at all: both
# files live outside every repo, shared across every project the
# active account/profile (or, for the shared file, the user) touches.
#
# This file is meant to be SOURCED, not executed directly. Every public
# function below takes a leading <repo_path> argument for signature
# consistency with every other arcanum script's repo_path-first-arg
# convention (see docs/agents/architecture/repo-path-threading.md) —
# it is accepted but unused/ignored here, since the global file's
# location never depends on which repo is calling.
#
# Alongside the read/write pair (global_config_read/global_config_write)
# for arbitrary namespaced keys, this file also carries the "global"
# migration scope's version pointer (global_config_get_version/
# global_config_set_version) — .migrations.version in either file,
# reading it with repo_config_get_version (see repo_config.sh)
# against the resolved file path. See arcanum/migrations/_manifest.sh
# for how the "global" applies_to scope and its "origin" use these
# pointers.
#
# Environment:
#   ARCANUM_GLOBAL_WRITE_FAILURES  internal, set by
#       arcanum/migrations/update_per_file.sh: a file to which every
#       skipped or refused write appends its warning line.

_GLOBAL_CONFIG_LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lock.sh
source "${_GLOBAL_CONFIG_LIB_DIR}/lock.sh"
# shellcheck source=repo_config.sh
source "${_GLOBAL_CONFIG_LIB_DIR}/repo_config.sh"

# _global_config_in_container
#   Exits 0 when running inside a container (ARCANUM_IN_DOCKER=1).
_global_config_in_container() {
  [[ "${ARCANUM_IN_DOCKER:-}" == "1" ]]
}

# _global_config_file
#   Prints the resolved path to the harness global config file, or
#   nothing if it can't be resolved (CLAUDE_CONFIG_DIR and HOME both
#   unset or empty; inside a container, CLAUDE_CONFIG_DIR unset or
#   empty). Always exits 0.
_global_config_file() {
  local dir="${CLAUDE_CONFIG_DIR:-}"
  if [[ -z "$dir" ]]; then
    ! _global_config_in_container && [[ -n "${HOME:-}" ]] || return 0
    dir="${HOME}/.claude"
  fi
  echo "${dir}/arcanum-config.json"
}

# _global_config_shared_file
#   Prints the resolved path to the shared global config file, or
#   nothing if it can't be resolved (HOME unset or empty; inside a
#   container, ARCANUM_HOST_HOME unset or empty). Always exits 0.
_global_config_shared_file() {
  local home="${HOME:-}"
  _global_config_in_container && home="${ARCANUM_HOST_HOME:-}"
  [[ -n "$home" ]] || return 0
  echo "${home}/.arcanum/config.json"
}

# _global_config_read_file <file> <namespace> <key>
#   global_config_read's presence-checked lookup against one file.
#   Prints nothing for an empty <file> argument, or a missing,
#   unreadable or malformed file. Always exits 0.
_global_config_read_file() {
  local file="$1" namespace="$2" key="$3"
  [[ -n "$file" && -f "$file" ]] || return 0

  if [[ "$key" == *.* ]]; then
    if jq -e --arg ns "$namespace" --arg k "$key" \
        '($k | split(".")) as $p | (.[$ns] // {}) | getpath($p) != null' "$file" >/dev/null 2>&1; then
      jq -c --arg ns "$namespace" --arg k "$key" \
        '($k | split(".")) as $p | (.[$ns] // {}) | getpath($p)' "$file"
    fi
  elif jq -e --arg ns "$namespace" --arg k "$key" \
      '(.[$ns] // {}) | has($k)' "$file" >/dev/null 2>&1; then
    jq -c --arg ns "$namespace" --arg k "$key" '.[$ns][$k]' "$file"
  fi

  return 0
}

# global_config_read <repo_path> <namespace> <key>
#   Prints (jq -c, compact) the effective global value of
#   .<namespace>.<key>: the harness file's when it defines the key (a
#   non-null value, so `false`/`0`/`""`/`[]` count), else the shared
#   file's when that one defines it. When neither defines it, a flat
#   key held as an explicit `null` still prints `null` (the harness
#   file's presence first). Prints nothing when no file holds the key,
#   or both are missing, malformed or unresolvable — a broken/absent
#   global tier must never error, only degrade to "no value". A broken
#   file on one side leaves the other one applying. Always exits 0 —
#   callers apply their own default for an empty result. <repo_path> is
#   accepted but unused/ignored, see this file's header.
#
#   <key> may be a dot-separated path (e.g. "agents.architect"), in
#   which case it's resolved as a nested path under <namespace> via jq
#   getpath instead of direct indexing, mirroring repo_config_read (see
#   repo_config.sh) — a getpath lookup that doesn't exist and one
#   that's explicitly `null` both count as "absent". Keys without a "."
#   behave exactly as before (direct .[$ns][$k] indexing).
global_config_read() {
  local namespace="$2" key="$3"
  local harness shared

  harness="$(_global_config_read_file "$(_global_config_file)" "$namespace" "$key")"
  if [[ -n "$harness" && "$harness" != "null" ]]; then
    echo "$harness"
    return 0
  fi

  shared="$(_global_config_read_file "$(_global_config_shared_file)" "$namespace" "$key")"
  if [[ -n "$shared" && "$shared" != "null" ]]; then
    echo "$shared"
  elif [[ -n "${harness:-$shared}" ]]; then
    echo "${harness:-$shared}"
  fi

  return 0
}

# _global_config_load <file>
#   Loads <file> for a write into _GLOBAL_CONFIG_BASE ("{}" for a
#   missing, empty or whitespace-only file). Returns 1, meaning the file
#   must not be overwritten, when it is malformed: unreadable, not a
#   regular file, not UTF-8, not valid JSON or not a JSON object.
_global_config_load() {
  local file="$1" content
  _GLOBAL_CONFIG_BASE="{}"
  [[ -e "$file" ]] || return 0
  [[ -f "$file" && -r "$file" ]] || return 1
  if command -v iconv >/dev/null 2>&1; then
    iconv -f UTF-8 -t UTF-8 "$file" >/dev/null 2>&1 || return 1
  fi
  content="$(cat "$file")" || return 1
  content="${content#$'\xef\xbb\xbf'}"
  [[ "$content" =~ [^[:space:]] ]] || return 0
  jq -es 'length == 1 and (.[0] | type == "object")' <<<"$content" >/dev/null 2>&1 || return 1
  _GLOBAL_CONFIG_BASE="$content"
}

# _global_config_holds <jq_test> <namespace> <key> [<json_value>]
#   Runs <jq_test> against _GLOBAL_CONFIG_BASE with $ns, $p (the key's
#   path) and $v bound. A non-object on the way counts as false.
_global_config_holds() {
  jq -e --arg ns "$2" --arg k "$3" --argjson v "${4:-null}" \
    '($k | split(".")) as $p | try ((.[$ns] // {}) | '"$1"') catch false' \
    <<<"$_GLOBAL_CONFIG_BASE" >/dev/null 2>&1
}

# _global_config_warn <reason> <namespace.key> [<hint>]
_global_config_warn() {
  local message="Warning: $1 — '$2' was not written${3:-}."
  echo "$message" >&2
  if [[ -n "${ARCANUM_GLOBAL_WRITE_FAILURES:-}" ]]; then
    echo "$message" >> "$ARCANUM_GLOBAL_WRITE_FAILURES" 2>/dev/null || true
  fi
}

# _global_config_refuse_in_container <namespace.key>
#   Exits 0, warning that <namespace.key> was not written, when inside a
#   container; 1 (silently) otherwise. Callers check it before anything
#   that would create a directory, lock or tmp file.
_global_config_refuse_in_container() {
  _global_config_in_container || return 1
  _global_config_warn "global config files are read-only inside a container" "$1"
}

# _global_config_apply <file> <namespace> <key> <json_value>
#   Writes onto the content _global_config_load left, atomically, and
#   reports on stderr. The caller holds <file>.lock. A value equal to
#   what <file> already holds writes nothing. A non-object on the way to
#   the key refuses the write as malformed.
_global_config_apply() {
  local file="$1" namespace="$2" key="$3" json_value="$4"
  local label="${namespace}.${key}"

  if _global_config_holds \
      'getpath($p[:-1]) | type == "object" and has($p[-1]) and .[$p[-1]] == $v' \
      "$namespace" "$key" "$json_value"; then
    echo "arcanum: ${label} unchanged; no global config file written" >&2
    return 0
  fi

  if ! jq --arg ns "$namespace" --arg k "$key" --argjson v "$json_value" \
      '.[$ns] = ((.[$ns] // {}) | setpath(($k | split(".")); $v))' \
      <<<"$_GLOBAL_CONFIG_BASE" 2>/dev/null > "${file}.tmp"; then
    rm -f "${file}.tmp"
    _global_config_warn "${file} is malformed" "$label"
    return 0
  fi
  mv "${file}.tmp" "$file"
  echo "arcanum: wrote ${label} to ${file}" >&2
}

# _global_config_write_locked <file> <namespace> <key> <json_value>
#   Takes <file>.lock (its directory must exist and be writable), then
#   loads, refuses a malformed file, and applies the write.
_global_config_write_locked() {
  local file="$1"
  # Read by _acquire_lock/_release_lock (lock.sh)
  # shellcheck disable=SC2034
  local LOCK_FILE="${file}.lock"
  _acquire_lock
  if _global_config_load "$file"; then
    _global_config_apply "$@"
  else
    _global_config_warn "${file} is malformed" "$2.$3"
  fi
  _release_lock
}

# _global_config_write_in <file> <namespace> <key> <json_value>
#   Creates <file>'s directory when missing, then writes <file> under its
#   lock. Warns and writes nothing when the directory can't be created or
#   written to.
_global_config_write_in() {
  local file="$1" dir
  dir="$(dirname "$file")"
  if ! mkdir -p "$dir" 2>/dev/null || [[ ! -w "$dir" ]]; then
    _global_config_warn "could not create the global config directory for ${file}" "$2.$3"
    return 0
  fi
  _global_config_write_locked "$@"
}

# _global_config_write_shared <namespace> <key> <json_value>
_global_config_write_shared() {
  local file
  file="$(_global_config_shared_file)"
  if [[ -z "$file" ]]; then
    _global_config_warn "could not resolve the shared global config (HOME is unset)" \
      "$1.$2" "; --claude-config-dir writes to a harness file"
    return 0
  fi
  _global_config_write_in "$file" "$@"
}

# _global_config_write_default <namespace> <key> <json_value>
#   The harness file when it defines the key (a non-null value), else the
#   shared file. Lock order: harness, then shared. The harness lock is
#   held until the shared write ends, and skipped (never creating the
#   directory) only when the harness location is unresolved or its
#   directory is missing (or not a directory). An existing directory that
#   can't be written to can't be locked, so it refuses the write.
_global_config_write_default() {
  local namespace="$1" key="$2" json_value="$3"
  local file dir="" harness_lock=""
  file="$(_global_config_file)"

  if [[ -n "$file" ]]; then
    dir="$(dirname "$file")"
    if [[ -d "$dir" ]]; then
      # _acquire_lock would retry forever here.
      if [[ ! -w "$dir" || ! -x "$dir" ]]; then
        _global_config_warn "could not create the global config directory for ${file}" "${namespace}.${key}"
        return 0
      fi
      harness_lock="${file}.lock"
      local LOCK_FILE="$harness_lock"
      _acquire_lock
    fi
  fi

  if [[ -n "$file" ]] && ! _global_config_load "$file"; then
    _global_config_warn "${file} is malformed" "${namespace}.${key}"
  elif [[ -n "$file" ]] && _global_config_holds 'getpath($p) != null' "$namespace" "$key"; then
    _global_config_apply "$file" "$namespace" "$key" "$json_value"
  else
    _global_config_write_shared "$namespace" "$key" "$json_value"
  fi

  if [[ -n "$harness_lock" ]]; then
    LOCK_FILE="$harness_lock"
    _release_lock
  fi
}

# global_config_write <repo_path> <namespace> <key> <json_value>
#                     [--shared | --claude-config-dir <dir>]
#   <json_value> is a pre-formed JSON literal string (e.g. true, false,
#   "a string", [1,2]) — the caller is responsible for shaping it.
#   Sets .<namespace>.<key> = <json_value> in one global file,
#   preserving any other content. A dotted <key> (e.g.
#   "auto.enhance-issue") is a nested path, mirroring
#   global_config_read: missing intermediate objects are created and
#   sibling keys are kept.
#
#   Target: with --claude-config-dir, <dir>/arcanum-config.json (<dir>
#   must be an existing directory); with --shared, the shared file;
#   otherwise the harness file when it defines the key, else the shared
#   file (its directory is created when needed). Each file is locked by
#   <file>.lock and written atomically (.tmp + mv); a malformed file is
#   never overwritten, and a malformed harness file also refuses a
#   default-targeted write. A value equal to what the target holds
#   writes nothing. Inside a container every target is refused and
#   nothing is created.
#
#   Reports on stderr only (stdout stays empty): the file written, that
#   nothing changed, or why the write was skipped or refused. Skips and
#   refusals still exit 0 — a broken global tier must never take down
#   anything relying on it. Exits 1 only for a bad <json_value> or bad
#   arguments. <repo_path> is accepted but unused/ignored, see this
#   file's header.
global_config_write() {
  local namespace="$2" key="$3" json_value="$4"
  local target="${5:-}" dir="${6:-}"

  case "$target" in
    "") [[ $# -le 4 ]] ;;
    --shared) [[ $# -eq 5 ]] ;;
    --claude-config-dir) [[ $# -eq 6 && -n "$dir" ]] ;;
    *) false ;;
  esac || {
    echo "Usage: global_config_write <repo_path> <namespace> <key> <json_value> [--shared | --claude-config-dir <dir>]" >&2
    return 1
  }

  if ! jq -n --argjson v "$json_value" 'null' >/dev/null 2>&1; then
    echo "Error: '${json_value}' is not a JSON value — '${namespace}.${key}' was not written." >&2
    return 1
  fi

  _global_config_refuse_in_container "${namespace}.${key}" && return 0

  case "$target" in
    --shared) _global_config_write_shared "$namespace" "$key" "$json_value" ;;
    --claude-config-dir)
      if [[ ! -d "$dir" ]]; then
        _global_config_warn "${dir} is not a directory" "${namespace}.${key}"
        return 0
      fi
      _global_config_write_in "${dir%/}/arcanum-config.json" "$namespace" "$key" "$json_value"
      ;;
    *) _global_config_write_default "$namespace" "$key" "$json_value" ;;
  esac
}

# _global_config_pointer_file <harness|shared>
#   Prints the resolved path of the file holding that pointer, or nothing
#   if its location can't be resolved. Always exits 0.
_global_config_pointer_file() {
  if [[ "$1" == "shared" ]]; then
    _global_config_shared_file
  else
    _global_config_file
  fi
}

# global_config_get_version <repo_path> [harness|shared]
#   Prints the global, cross-project migrations version pointer
#   (.migrations.version — same namespaced shape the local-only pointer
#   already uses in .claude/state/arcanum-config.json) of the harness
#   file (default) or the shared file, never falling through from one to
#   the other. Prints nothing if the file's location can't be resolved,
#   or the file/field is absent, or the file is malformed. Read-only, no
#   locking. Always exits 0. <repo_path> is accepted but unused/ignored,
#   see this file's header.
global_config_get_version() {
  local file
  file="$(_global_config_pointer_file "${2:-harness}")"
  [[ -n "$file" ]] || return 0
  repo_config_get_version "$file" migrations || true
}

# global_config_set_version <repo_path> <version> [harness|shared]
#   Sets the global, cross-project migrations version pointer
#   (.migrations.version) in the harness file (default) or the shared
#   file: a pointer stays with the file it describes, it is not a
#   targeted write. Creates the file's directory when missing, so a
#   caller that must not create the harness folder passes "shared".
#   Lock-protected, atomic write. Degrades silently (warns on stderr, writes nothing, still
#   exits 0) if the file's location can't be resolved, its directory
#   can't be created or written to, or the file is malformed (never
#   overwritten). Inside a container it is refused and nothing is
#   created. <repo_path> is accepted but unused/ignored, see this file's
#   header.
global_config_set_version() {
  local version="$2" origin="${3:-harness}"
  local file dir
  _global_config_refuse_in_container "migrations.version" && return 0
  file="$(_global_config_pointer_file "$origin")"
  if [[ -z "$file" ]]; then
    local missing="a global config location (no \$HOME or \$CLAUDE_CONFIG_DIR)"
    [[ "$origin" == "shared" ]] && missing="the shared global config location (HOME is unset)"
    _global_config_warn "could not resolve ${missing}" "migrations.version"
    return 0
  fi
  dir="$(dirname "$file")"
  if ! mkdir -p "$dir" 2>/dev/null || [[ ! -w "$dir" ]]; then
    _global_config_warn "could not create the global config directory for ${file}" "migrations.version"
    return 0
  fi

  # Read by _acquire_lock/_release_lock (lock.sh)
  # shellcheck disable=SC2034
  local LOCK_FILE="${file}.lock"
  _acquire_lock
  if _global_config_load "$file" && jq --arg v "$version" \
      '.migrations = ((.migrations // {}) | .version = $v)' \
      <<<"$_GLOBAL_CONFIG_BASE" 2>/dev/null > "${file}.tmp"; then
    mv "${file}.tmp" "$file"
  else
    rm -f "${file}.tmp"
    _global_config_warn "${file} is malformed" "migrations.version"
  fi
  _release_lock
}
