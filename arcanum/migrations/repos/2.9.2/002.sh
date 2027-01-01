#!/usr/bin/env bash
# Migration 002 (next): replace the `Needs Input` entry of this checkout's
# .claude/state/init-claude-config.json with `Question:5319e7`
# (issue #1152). Config-only — the live GitHub labels are migration 001's
# job. An existing `question` entry (case-insensitive) is left untouched.
# See 002.md for a human-readable summary.
#
# Usage: 002.sh config
#        002.sh run

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

INIT_CLAUDE_CONFIG=".claude/state/init-claude-config.json"
WRITE_LABEL_CONFIG="${SCRIPT_DIR}/../../../../init-claude/scripts/write_label_config.sh"

OLD_LABEL_NAME="Needs Input"
NEW_LABEL_NAME="Question"
NEW_LABEL_COLOR="5319e7"

cmd_config() {
  echo '{"skippable": true}'
}

# entry_names <name>
#   Prints the names of the config entries matching <name>
#   case-insensitively, one per line, as spelled in the config.
entry_names() {
  jq -r --arg name "$1" \
    '(.labels // [])[] | .name // "" | select(ascii_downcase == ($name | ascii_downcase))' \
    "$INIT_CLAUDE_CONFIG"
}

cmd_run() {
  if [[ ! -f "$INIT_CLAUDE_CONFIG" ]]; then
    echo "No ${INIT_CLAUDE_CONFIG}; skipping."
    return 0
  fi

  local old_entries new_entries
  old_entries="$(entry_names "$OLD_LABEL_NAME")"
  new_entries="$(entry_names "$NEW_LABEL_NAME")"

  if [[ -n "$old_entries" ]]; then
    local names=() name
    while IFS= read -r name; do
      names+=("$name")
    done <<< "$old_entries"

    "$WRITE_LABEL_CONFIG" remove "$INIT_CLAUDE_CONFIG" "${names[@]}"
    echo "Removed '${OLD_LABEL_NAME}' from ${INIT_CLAUDE_CONFIG}."
  fi

  if [[ -n "$new_entries" ]]; then
    echo "'${NEW_LABEL_NAME}' already present in ${INIT_CLAUDE_CONFIG}."
    return 0
  fi

  "$WRITE_LABEL_CONFIG" add "$INIT_CLAUDE_CONFIG" "${NEW_LABEL_NAME}:${NEW_LABEL_COLOR}"
  echo "Added '${NEW_LABEL_NAME}:${NEW_LABEL_COLOR}' to ${INIT_CLAUDE_CONFIG}."
}

case "${1:-}" in
  config) cmd_config ;;
  run) cmd_run ;;
  *)
    echo "Usage: $0 {config|run}" >&2
    exit 1
    ;;
esac
