#!/usr/bin/env bash
# Standalone coverage for the two global config files as read and written by
# arcanum/_lib/global_config.sh and arcanum/_lib/config_chain.sh: the
# harness file, with the shared ~/.arcanum/config.json as fallback.
#
# Usage: bash arcanum/_lib/test_global_config.sh  (no arguments)
# Exit 0 on success, non-zero with a message on stderr on failure.
# Runs entirely under a temporary HOME and CLAUDE_CONFIG_DIR.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

assert_eq() {
  [[ "$2" == "$1" ]] || fail "$3: expected '$1', got '$2'"
}

TMP_DIR=""
cleanup() {
  [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]] && rm -rf "$TMP_DIR"
}
trap cleanup EXIT

TMP_DIR="$(mktemp -d)"
TEST_HOME="${TMP_DIR}/home"
REPO_DIR="${TMP_DIR}/repo"
CONFIG_DIR="${TMP_DIR}/harness"
HARNESS_FILE="${CONFIG_DIR}/arcanum-config.json"
SHARED_DIR="${TEST_HOME}/.arcanum"
SHARED_FILE="${SHARED_DIR}/config.json"

unset ARCANUM_IN_DOCKER ARCANUM_HOST_HOME
export HOME="$TEST_HOME"
export CLAUDE_CONFIG_DIR="$CONFIG_DIR"
mkdir -p "$TEST_HOME" "$CONFIG_DIR" \
  "${REPO_DIR}/.claude/state" "${REPO_DIR}/.claude/configuration"
cd "$REPO_DIR"

# shellcheck source=config_chain.sh
source "${SCRIPT_DIR}/config_chain.sh"

read_global() {
  # config-key: git.email
  # config-key: git.agents.<agent>
  # config-key: git.safe_branch
  # config-key: git.remove_coauthors
  global_config_read "." git "$1"
}

read_chain() {
  # config-key: git.email
  # config-key: git.agents.<agent>
  # config-key: git.safe_branch
  # config-key: git.remove_coauthors
  config_chain_read "." git "$@"
}

# --- Missing shared directory: no value, nothing created ---

assert_eq "" "$(read_global email)" "no files"
assert_eq "" "$(read_chain email)" "no files (chain)"
[[ ! -e "$SHARED_DIR" ]] || fail "a read created ${SHARED_DIR}"

# --- Shared fallback and harness precedence ---

mkdir -p "$SHARED_DIR"
echo '{"git": {"email": "shared", "agents": {"a": "s"}}}' > "$SHARED_FILE"
assert_eq '"shared"' "$(read_global email)" "shared only"
assert_eq '"shared"' "$(read_chain email)" "shared only (chain)"
assert_eq '"s"' "$(read_global agents.a)" "shared only, dotted"
assert_eq '"shared"' "$(config_tier_read "." global git email)" "tier read"

echo '{"git": {"email": "harness"}}' > "$HARNESS_FILE"
assert_eq '"harness"' "$(read_global email)" "harness wins"
assert_eq '"harness"' "$(read_chain email)" "harness wins (chain)"
assert_eq '"s"' "$(read_global agents.a)" "key-by-key fall-through"

# --- null does not define a key; "", false, 0 and [] do ---

echo '{"git": {"email": null, "agents": {"a": null}}}' > "$HARNESS_FILE"
assert_eq '"shared"' "$(read_global email)" "harness null"
assert_eq '"shared"' "$(read_chain email)" "harness null (chain)"
assert_eq '"s"' "$(read_global agents.a)" "harness null, dotted"

for value in '""' 'false' '0' '[]'; do
  echo "{\"git\": {\"email\": ${value}, \"agents\": {\"a\": ${value}}}}" > "$HARNESS_FILE"
  assert_eq "$value" "$(read_global email)" "harness ${value}"
  assert_eq "$value" "$(read_chain email)" "harness ${value} (chain)"
  assert_eq "$value" "$(read_global agents.a)" "harness ${value}, dotted"
done

# --- Arrays and objects are not merged ---

echo '{"git": {"remove_coauthors": ["h"], "agents": {"a": {"h": 1}}}}' > "$HARNESS_FILE"
echo '{"git": {"remove_coauthors": ["s"], "agents": {"a": {"s": 1}}}}' > "$SHARED_FILE"
assert_eq '["h"]' "$(read_chain remove_coauthors)" "array"
assert_eq '{"h":1}' "$(read_chain agents.a)" "object"

# --- All keys are tried in the harness file before the shared one ---

echo '{"git": {"email": "h"}}' > "$HARNESS_FILE"
echo '{"git": {"agents": {"a": "s"}}}' > "$SHARED_FILE"
assert_eq '"h"' "$(read_chain agents.a email)" "harness key beats shared key"

# --- Local and repo tiers win over both global files ---

echo '{"git": {"agents": {"a": "repo"}}}' > ".claude/configuration/arcanum-repo-config.json"
assert_eq '"repo"' "$(read_chain agents.a)" "repo beats shared"
rm ".claude/configuration/arcanum-repo-config.json"

# --- A malformed file on one side leaves the other applying ---

echo 'not json' > "$HARNESS_FILE"
assert_eq '"s"' "$(read_chain agents.a)" "malformed harness"
assert_eq '"s"' "$(read_global agents.a)" "malformed harness (tier)"
echo '{"git": {"agents": {"a": "h"}}}' > "$HARNESS_FILE"
echo 'not json' > "$SHARED_FILE"
assert_eq '"h"' "$(read_chain agents.a)" "malformed shared"
assert_eq "" "$(read_chain safe_branch)" "malformed shared, absent key"

# --- Unresolved locations ---

echo '{"git": {"email": "harness"}}' > "$HARNESS_FILE"
echo '{"git": {"email": "shared", "safe_branch": "shared"}}' > "$SHARED_FILE"

# HOME unset or empty: only CLAUDE_CONFIG_DIR locates a file.
assert_eq '"harness"' "$(unset HOME; read_chain email)" "HOME unset"
assert_eq "" "$(unset HOME; read_chain safe_branch)" "HOME unset, shared skipped"
assert_eq "" "$(HOME=""; read_chain safe_branch)" "HOME empty, shared skipped"

# CLAUDE_CONFIG_DIR unset or empty: the harness file is under HOME.
mkdir -p "${TEST_HOME}/.claude"
echo '{"git": {"email": "default"}}' > "${TEST_HOME}/.claude/arcanum-config.json"
assert_eq '"default"' "$(unset CLAUDE_CONFIG_DIR; read_chain email)" "default harness dir"
assert_eq '"default"' "$(CLAUDE_CONFIG_DIR=""; read_chain email)" "empty CLAUDE_CONFIG_DIR"

# Both unset: neither resolves, and writes are skipped with a warning.
assert_eq "" "$(unset HOME CLAUDE_CONFIG_DIR; _global_config_file)" "harness unresolved"
assert_eq "" "$(unset HOME CLAUDE_CONFIG_DIR; _global_config_shared_file)" "shared unresolved"
assert_eq "" "$(unset HOME CLAUDE_CONFIG_DIR; read_chain email)" "both unset"
warning="$(unset HOME CLAUDE_CONFIG_DIR; global_config_write "." git email '"x"' 2>&1)"
[[ "$warning" == *"was not written"* ]] || fail "both unset write: got '${warning}'"

# --- Writes: targeting ---

# write_key <key> <json_value> [target flags]: stderr into $ERR, stdout
# must stay empty.
ERR=""
write_key() {
  local out
  # config-key: git.email
  # config-key: git.agents.<agent>
  # config-key: git.safe_branch
  out="$(global_config_write "." git "$@" 2>"${TMP_DIR}/err")" || fail "write $* failed"
  [[ -z "$out" ]] || fail "write $* printed on stdout: ${out}"
  ERR="$(cat "${TMP_DIR}/err")"
}

assert_wrote() { assert_eq "arcanum: wrote git.$1 to $2" "$ERR" "report ($3)"; }
assert_malformed() {
  assert_eq "Warning: $1 is malformed — 'git.$2' was not written." "$ERR" "$3"
}
reset_files() {
  rm -rf "$CONFIG_DIR" "$SHARED_DIR"
  mkdir -p "$CONFIG_DIR"
}
no_locks() {
  [[ -z "$(find "$TMP_DIR" -name '*.lock' -o -name '*.tmp')" ]] || fail "$1: lock or tmp left behind"
}

# The harness file defines the key: updated in place, other content kept.
reset_files
echo '{"z": 1, "git": {"email": "old", "other": true}}' > "$HARNESS_FILE"
write_key email '"new"'
assert_wrote email "$HARNESS_FILE" "harness defines"
assert_eq '{"z":1,"git":{"email":"new","other":true}}' "$(jq -c . "$HARNESS_FILE")" "content kept"
[[ ! -e "$SHARED_DIR" ]] || fail "harness write created ${SHARED_DIR}"

# "", false, 0 and [] define a key.
for value in '""' 'false' '0' '[]'; do
  echo "{\"git\": {\"email\": ${value}}}" > "$HARNESS_FILE"
  write_key email '"d"'
  assert_wrote email "$HARNESS_FILE" "harness ${value}"
done

# Omitted or null in the harness file: the shared file is written.
reset_files
harness='{"git": {"agents": {"a": null}}}'
echo "$harness" > "$HARNESS_FILE"
write_key agents.a '"s"'
assert_wrote agents.a "$SHARED_FILE" "harness null"
assert_eq "$harness" "$(cat "$HARNESS_FILE")" "harness null kept"
assert_eq '{"git":{"agents":{"a":"s"}}}' "$(jq -c . "$SHARED_FILE")" "shared created"
assert_eq '"s"' "$(read_global agents.a)" "write takes effect"

# Unchanged values write nothing.
write_key agents.a '"s"'
assert_eq "arcanum: git.agents.a unchanged; no global config file written" "$ERR" "unchanged"
echo '{"git":{"email":"same"}}' > "$HARNESS_FILE"
write_key email '"same"'
assert_eq "arcanum: git.email unchanged; no global config file written" "$ERR" "unchanged (harness)"
assert_eq '{"git":{"email":"same"}}' "$(cat "$HARNESS_FILE")" "not rewritten"

# --shared targets the shadowed file.
write_key email '"shadowed"' --shared
assert_wrote email "$SHARED_FILE" "--shared"
assert_eq "same" "$(jq -r '.git.email' "$HARNESS_FILE")" "--shared leaves harness"

# --claude-config-dir targets that harness file, key defined or not.
other="${TMP_DIR}/other"
mkdir -p "$other"
write_key safe_branch '"o"' --claude-config-dir "$other"
assert_wrote safe_branch "${other}/arcanum-config.json" "--claude-config-dir"
write_key safe_branch '"o"' --claude-config-dir "${TMP_DIR}/absent"
assert_eq "Warning: ${TMP_DIR}/absent is not a directory — 'git.safe_branch' was not written." "$ERR" "missing dir"
[[ ! -e "${TMP_DIR}/absent" ]] || fail "explicit target created its directory"
no_locks targeting

# config_tier_write passes the target through.
# config-key: git.safe_branch
config_tier_write "." global git safe_branch '"t"' --shared 2>/dev/null
assert_eq "t" "$(jq -r '.git.safe_branch' "$SHARED_FILE")" "tier write --shared"

# A missing or non-directory harness location is not created.
rm -rf "$CONFIG_DIR"
write_key email '"m"'
assert_wrote email "$SHARED_FILE" "missing harness dir"
[[ ! -e "$CONFIG_DIR" ]] || fail "default write created the harness directory"
echo x > "$CONFIG_DIR"
write_key email '"n"'
assert_wrote email "$SHARED_FILE" "harness location is a file"
rm "$CONFIG_DIR"

# An existing but unwritable harness directory can't be locked: a default
# write is refused, --shared is not. Root ignores the permissions.
if [[ "$(id -u)" != 0 ]]; then
  for defined in '{}' '{"git": {"email": "h"}}'; do
    reset_files
    echo "$defined" > "$HARNESS_FILE"
    chmod 555 "$CONFIG_DIR"
    write_key email '"u"'
    assert_eq "Warning: could not create the global config directory for ${HARNESS_FILE} — 'git.email' was not written." "$ERR" "unwritable harness dir: ${defined}"
    assert_eq "$defined" "$(cat "$HARNESS_FILE")" "unwritable harness kept"
    [[ ! -e "$SHARED_DIR" ]] || fail "unwritable harness dir: shared written"
    write_key email '"u"' --shared
    assert_wrote email "$SHARED_FILE" "--shared with unwritable harness dir"
    chmod 755 "$CONFIG_DIR"
    no_locks "unwritable harness dir"
  done
fi

# --- Writes: lock order ---

reset_files
_real_acquire="$(declare -f _acquire_lock)"
eval "_original_acquire_lock${_real_acquire#_acquire_lock}"
_acquire_lock() {
  echo "$LOCK_FILE" >> "${TMP_DIR}/locks"
  _original_acquire_lock
}
: > "${TMP_DIR}/locks"
write_key email '"l"'
assert_eq "${HARNESS_FILE}.lock ${SHARED_FILE}.lock" "$(tr '\n' ' ' < "${TMP_DIR}/locks" | sed 's/ $//')" "lock order"
: > "${TMP_DIR}/locks"
write_key email '"l2"' --shared
assert_eq "${SHARED_FILE}.lock" "$(cat "${TMP_DIR}/locks")" "--shared lock"
rm -rf "$CONFIG_DIR"
: > "${TMP_DIR}/locks"
write_key email '"l3"'
assert_eq "${SHARED_FILE}.lock" "$(cat "${TMP_DIR}/locks")" "no harness dir lock"
eval "$_real_acquire"
no_locks "lock order"

# --- Writes: malformed files are never overwritten ---

for content in 'not json' '[1]' 'null' '{} {}' "$(printf '{"a":"\377"}')"; do
  reset_files
  mkdir -p "$SHARED_DIR"
  printf '%s\n' "$content" > "$HARNESS_FILE"
  before="$(cat "$HARNESS_FILE")"

  write_key email '"x"'
  assert_malformed "$HARNESS_FILE" email "malformed harness: ${content}"
  [[ ! -e "$SHARED_FILE" ]] || fail "malformed harness: shared written"
  write_key email '"x"' --claude-config-dir "$CONFIG_DIR"
  assert_malformed "$HARNESS_FILE" email "malformed explicit harness: ${content}"
  global_config_set_version "." "2.0.0" 2>"${TMP_DIR}/err"
  assert_eq "Warning: ${HARNESS_FILE} is malformed — 'migrations.version' was not written." \
    "$(cat "${TMP_DIR}/err")" "pointer on malformed"
  assert_eq "$before" "$(cat "$HARNESS_FILE")" "harness kept: ${content}"

  write_key email '"x"' --shared
  assert_wrote email "$SHARED_FILE" "--shared ignores malformed harness"

  printf '%s\n' "$content" > "$SHARED_FILE"
  echo '{}' > "$HARNESS_FILE"
  write_key email '"x"'
  assert_malformed "$SHARED_FILE" email "malformed shared: ${content}"
  write_key email '"x"' --shared
  assert_malformed "$SHARED_FILE" email "malformed --shared: ${content}"
  assert_eq "$before" "$(cat "$SHARED_FILE")" "shared kept: ${content}"

  echo '{"git": {"email": "h"}}' > "$HARNESS_FILE"
  write_key email '"y"'
  assert_wrote email "$HARNESS_FILE" "harness target with malformed shared"
  no_locks "malformed: ${content}"
done

# A non-object on the way to the key refuses the write.
reset_files
mkdir -p "$SHARED_DIR"
echo '{"git": "text"}' > "$SHARED_FILE"
write_key email '"x"'
assert_malformed "$SHARED_FILE" email "non-object namespace"
assert_eq '{"git": "text"}' "$(cat "$SHARED_FILE")" "non-object kept"

# Empty and whitespace-only files are not malformed.
reset_files
: > "$HARNESS_FILE"
write_key email '"e"'
assert_wrote email "$SHARED_FILE" "empty harness"
echo '   ' > "$SHARED_FILE"
write_key email '"e"'
assert_wrote email "$SHARED_FILE" "whitespace shared"

# An invalid JSON value is a caller error.
if global_config_write "." git email 'nope' 2>/dev/null; then fail "invalid value accepted"; fi
if global_config_write "." git email '1' --bogus 2>/dev/null; then fail "unknown flag accepted"; fi

# --- Writes: unresolved locations and uncreatable directory ---

reset_files
HOME_UNSET="Warning: could not resolve the shared global config (HOME is unset) — 'git.email' was not written; --claude-config-dir writes to a harness file."
warning="$(unset HOME; global_config_write "." git email '"x"' 2>&1)"
assert_eq "$HOME_UNSET" "$warning" "HOME unset, key not in harness"
[[ ! -e "$HARNESS_FILE" ]] || fail "HOME unset fell back to the harness file"
warning="$(unset HOME CLAUDE_CONFIG_DIR; global_config_write "." git email '"x"' 2>&1)"
assert_eq "$HOME_UNSET" "$warning" "both unset"
echo '{"git": {"email": "h"}}' > "$HARNESS_FILE"
warning="$(unset HOME; global_config_write "." git email '"x"' 2>&1)"
assert_eq "arcanum: wrote git.email to ${HARNESS_FILE}" "$warning" "HOME unset, harness write"

reset_files
echo x > "$SHARED_DIR"
write_key email '"x"'
assert_eq "Warning: could not create the global config directory for ${SHARED_FILE} — 'git.email' was not written." "$ERR" "shared directory is a file"
rm "$SHARED_DIR"
no_locks unresolved

# --- Each file keeps its own version pointer ---

reset_files
mkdir -p "$SHARED_DIR"
echo '{"migrations": {"version": "9.9.9"}}' > "$SHARED_FILE"
assert_eq "" "$(global_config_get_version ".")" "pointer not read from shared"
global_config_set_version "." "1.2.3"
assert_eq "1.2.3" "$(jq -r '.migrations.version' "$HARNESS_FILE")" "pointer target"
assert_eq "9.9.9" "$(jq -r '.migrations.version' "$SHARED_FILE")" "shared pointer untouched"
assert_eq "9.9.9" "$(global_config_get_version "." shared)" "shared pointer read"
global_config_set_version "." "2.3.4" shared
assert_eq "2.3.4" "$(jq -r '.migrations.version' "$SHARED_FILE")" "shared pointer target"
assert_eq "1.2.3" "$(global_config_get_version "." harness)" "harness pointer untouched"
echo 'not json' > "$SHARED_FILE"
assert_eq "" "$(global_config_get_version "." shared)" "malformed pointer file"
rm -rf "$CONFIG_DIR" "$SHARED_DIR"
global_config_set_version "." "2.0.0" shared
[[ ! -e "$CONFIG_DIR" ]] || fail "shared pointer write created the harness directory"

# --- Skipped or refused writes are collected ---

reset_files
export ARCANUM_GLOBAL_WRITE_FAILURES="${TMP_DIR}/failures"
: > "$ARCANUM_GLOBAL_WRITE_FAILURES"
write_key email '"x"'
write_key email '"x"'
assert_eq "" "$(cat "$ARCANUM_GLOBAL_WRITE_FAILURES")" "written and unchanged are not failures"
echo 'not json' > "$SHARED_FILE"
write_key email '"y"'
assert_eq "$ERR" "$(cat "$ARCANUM_GLOBAL_WRITE_FAILURES")" "refused write collected"
unset ARCANUM_GLOBAL_WRITE_FAILURES

# --- Inside a container ---

HOST_HOME="${TMP_DIR}/host-home"
HOST_SHARED="${HOST_HOME}/.arcanum/config.json"
reset_files
mkdir -p "$SHARED_DIR" "${HOST_HOME}/.arcanum" "${TEST_HOME}/.claude"
echo '{"git": {"safe_branch": "container"}}' > "$SHARED_FILE"
echo '{"git": {"email": "host-shared", "safe_branch": "host-shared"}}' > "$HOST_SHARED"
echo '{"git": {"email": "harness"}}' > "$HARNESS_FILE"
echo '{"git": {"email": "default"}}' > "${TEST_HOME}/.claude/arcanum-config.json"

# Outside a container ARCANUM_HOST_HOME is ignored.
assert_eq '"container"' "$(export ARCANUM_HOST_HOME="$HOST_HOME"; read_chain safe_branch)" "host home ignored natively"

export ARCANUM_IN_DOCKER=1 ARCANUM_HOST_HOME="$HOST_HOME"
assert_eq "$HOST_SHARED" "$(_global_config_shared_file)" "container shared file"
assert_eq '"harness"' "$(read_chain email)" "container harness"
assert_eq '"host-shared"' "$(read_chain safe_branch)" "container shared"
assert_eq "" "$(unset ARCANUM_HOST_HOME; read_chain safe_branch)" "host home unset"
assert_eq "" "$(ARCANUM_HOST_HOME=""; read_chain safe_branch)" "host home empty"
assert_eq "" "$(unset CLAUDE_CONFIG_DIR; _global_config_file)" "container harness unresolved"
assert_eq '"host-shared"' "$(unset CLAUDE_CONFIG_DIR; read_chain email)" "container never uses HOME for the harness"

# Every write is refused, creating nothing.
refused() {
  echo "Warning: global config files are read-only inside a container — '$1' was not written."
}
snapshot() {
  find "$TMP_DIR" ! -name err | sort
  cat "$HARNESS_FILE" "$SHARED_FILE" "$HOST_SHARED"
}
before="$(snapshot)"
for target in "" --shared "--claude-config-dir $CONFIG_DIR" "--claude-config-dir ${TMP_DIR}/absent"; do
  # shellcheck disable=SC2086  # the target flags are meant to split
  write_key email '"c"' $target
  assert_eq "$(refused git.email)" "$ERR" "container write: ${target}"
done
# config-key: git.email
config_tier_write "." global git email '"c"' 2>"${TMP_DIR}/err"
assert_eq "$(refused git.email)" "$(cat "${TMP_DIR}/err")" "container tier write"
global_config_set_version "." "3.0.0" 2>"${TMP_DIR}/err"
assert_eq "$(refused migrations.version)" "$(cat "${TMP_DIR}/err")" "container pointer"
assert_eq "$before" "$(snapshot)" "container writes changed something"

reset_files
rm -rf "$HOST_HOME"
write_key email '"c"'
assert_eq "$(refused git.email)" "$ERR" "container write, no files"
global_config_set_version "." "3.0.0" 2>/dev/null
[[ ! -e "$HOST_HOME" && ! -e "$SHARED_DIR" && ! -e "$HARNESS_FILE" ]] || fail "container write created a file"
no_locks container

if global_config_write "." git email 'nope' 2>/dev/null; then fail "container: invalid value accepted"; fi
unset ARCANUM_IN_DOCKER ARCANUM_HOST_HOME

# --- Migration runner: one pointer per global file ---

INSTALL="${TMP_DIR}/install/arcanum"
mkdir -p "${INSTALL}/migrations/repos"
cp -R "${SCRIPT_DIR}" "${INSTALL}/_lib"
cp "${SCRIPT_DIR}"/../migrations/*.sh "${INSTALL}/migrations/"
RUN="${INSTALL}/migrations/run.sh"
export HOME="$TEST_HOME" CLAUDE_CONFIG_DIR="$CONFIG_DIR"
unset ARCANUM_MIGRATIONS_HARNESS_FOLDER

# add_version <version> <origin or ""> <skippable> <run_body>
add_version() {
  local dir="${INSTALL}/migrations/repos/$1" origin=""
  [[ -z "$2" ]] || origin=", \"origin\": \"$2\""
  mkdir -p "$dir"
  echo "[{\"id\": \"001\", \"type\": \"script\", \"file\": \"001.sh\", \"skippable\": $3, \"applies_to\": \"global\"${origin}}]" \
    > "${dir}/migrations.json"
  printf '#!/usr/bin/env bash\nset -euo pipefail\nsource "%s"\n%s\n' \
    "${INSTALL}/_lib/global_config.sh" "$4" > "${dir}/001.sh"
  chmod +x "${dir}/001.sh"
}
reset_runner() {
  reset_files
  rm -rf "${INSTALL}/migrations/repos" "${REPO_DIR}/.claude/state/arcanum-errors.json"
  mkdir -p "${INSTALL}/migrations/repos"
}
# pointers: "<harness pointer>|<shared pointer>"
pointers() {
  echo "$(global_config_get_version ".")|$(global_config_get_version "." shared)"
}
check_lines() {
  "$RUN" --repo "$REPO_DIR" check 2>/dev/null | grep -v '^CURRENT=\|^LOCAL=' | tr '\n' ' ' | sed 's/ $//'
}
apply_all() {
  "$RUN" --repo "$REPO_DIR" apply --all > "${TMP_DIR}/out" 2>&1
}

# Harness folder present: harness entries only, no SHARED= line.
reset_runner
add_version 1.0.0 "" true ":"
assert_eq "GLOBAL=0.0.0 PENDING=1.0.0" "$(check_lines)" "check, harness only"
apply_all || fail "apply harness: $(cat "${TMP_DIR}/out")"
assert_eq "1.0.0|" "$(pointers)" "harness pointer advanced"
[[ ! -e "$SHARED_FILE" ]] || fail "shared file created without a shared entry"

# A shared entry uses the shared pointer.
add_version 1.1.0 shared true ":"
assert_eq "GLOBAL=1.0.0 SHARED=0.0.0 PENDING=1.1.0" "$(check_lines)" "check, shared entry"
apply_all || fail "apply shared: $(cat "${TMP_DIR}/out")"
assert_eq "1.0.0|1.1.0" "$(pointers)" "shared pointer advanced"
assert_eq "GLOBAL=1.0.0 SHARED=1.1.0 STATUS=up_to_date" "$(check_lines)" "up to date"

# No harness folder: everything uses the shared pointer, even when an
# entry creates the folder mid-run.
reset_runner
rm -rf "$CONFIG_DIR"
add_version 1.0.0 "" true 'mkdir -p "$CLAUDE_CONFIG_DIR"'
add_version 1.1.0 "" true ":"
assert_eq "GLOBAL=0.0.0 PENDING=1.0.0 PENDING=1.1.0" "$(check_lines)" "check, no harness folder"
apply_all || fail "apply without harness folder: $(cat "${TMP_DIR}/out")"
assert_eq "|1.1.0" "$(pointers)" "no harness folder pointer"
[[ ! -e "$HARNESS_FILE" ]] || fail "harness pointer written mid-run"
# The folder has appeared: harness entries run again.
assert_eq "GLOBAL=0.0.0 PENDING=1.0.0 PENDING=1.1.0" "$(check_lines)" "folder appeared"

# Both locations unresolved: nothing advances.
reset_runner
add_version 1.0.0 "" true ":"
(unset HOME CLAUDE_CONFIG_DIR; apply_all) || true
grep -q 'cannot resolve the global config location' "${TMP_DIR}/out" || fail "unresolved: no error"
assert_eq "|" "$(pointers)" "unresolved pointers"

# A refused write (malformed file) halts, even when skippable.
reset_runner
mkdir -p "$SHARED_DIR"
echo 'not json' > "$SHARED_FILE"
add_version 1.0.0 "" true 'global_config_write "." git email "\"x\""'
add_version 1.1.0 "" true 'touch "${HOME}/ran-1.1.0"'
if apply_all; then fail "refused write did not halt"; fi
grep -q "is malformed" "${TMP_DIR}/out" || fail "refused write not reported: $(cat "${TMP_DIR}/out")"
assert_eq "|" "$(pointers)" "refused write advanced a pointer"
[[ ! -e "${TEST_HOME}/ran-1.1.0" ]] || fail "later version ran after a refused write"

# A skipped write (HOME unset) halts too.
reset_runner
add_version 1.0.0 "" true 'global_config_write "." git email "\"x\""'
if (unset HOME; apply_all); then fail "skipped write did not halt"; fi
assert_eq "|" "$(pointers)" "skipped write advanced a pointer"

# An unchanged value is not one.
reset_runner
echo '{"git": {"email": "x"}}' > "$HARNESS_FILE"
add_version 1.0.0 "" false 'global_config_write "." git email "\"x\""'
apply_all || fail "unchanged write halted: $(cat "${TMP_DIR}/out")"
assert_eq "1.0.0|" "$(pointers)" "unchanged write"

# Invalid origin is an error.
for bad in '"applies_to": "global", "origin": "other"' '"applies_to": "repo", "origin": "harness"'; do
  reset_runner
  mkdir -p "${INSTALL}/migrations/repos/1.0.0"
  echo "[{\"id\": \"001\", \"type\": \"script\", \"file\": \"001.sh\", \"skippable\": true, ${bad}}]" \
    > "${INSTALL}/migrations/repos/1.0.0/migrations.json"
  if "$RUN" --repo "$REPO_DIR" check > "${TMP_DIR}/out" 2>&1; then fail "accepted: ${bad}"; fi
  grep -q 'invalid "origin"' "${TMP_DIR}/out" || fail "origin error: $(cat "${TMP_DIR}/out")"
done

echo "OK: global config reads and writes target the harness and shared files"
