#!/usr/bin/env bash
# Standalone coverage for the two global config files as read by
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

# --- Writes and the version pointer stay on the harness file ---

rm "$HARNESS_FILE"
shared_before="$(cat "$SHARED_FILE")"
global_config_write "." git safe_branch '"written"'
global_config_set_version "." "1.2.3"
assert_eq "written" "$(jq -r '.git.safe_branch' "$HARNESS_FILE")" "write target"
assert_eq "1.2.3" "$(jq -r '.migrations.version' "$HARNESS_FILE")" "pointer target"
assert_eq "$shared_before" "$(cat "$SHARED_FILE")" "shared file untouched"

# The pointer is never read from the shared file.
rm "$HARNESS_FILE"
echo '{"migrations": {"version": "9.9.9"}}' > "$SHARED_FILE"
assert_eq "" "$(global_config_get_version ".")" "pointer not read from shared"

echo "OK: global config reads fall back to the shared file"
