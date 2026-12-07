#!/usr/bin/env bash
# Migration 003 (next): add the five spec type labels (Spec Generation,
# Spec Enhancement, Spec Split, Spec Implementation, Spec Fold) to this
# checkout's .claude/state/init-claude-config.json if they are not already
# there (issue #965), so a future manual sync_labels.sh re-run stays
# consistent with the init-claude defaults. Config-only — the live GitHub
# labels are migration 002's job. An existing entry with the same name
# (case-insensitive) is left untouched. See 003.md for a human-readable
# summary.
#
# Usage: 003.sh config
#        003.sh run

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../../_lib/spec_type_labels.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../../_lib/spec_type_labels.sh"

INIT_CLAUDE_CONFIG=".claude/state/init-claude-config.json"
WRITE_LABEL_CONFIG="${SCRIPT_DIR}/../../../../init-claude/scripts/write_label_config.sh"

cmd_config() {
  echo '{"skippable": true}'
}

cmd_run() {
  if [[ ! -f "$INIT_CLAUDE_CONFIG" ]]; then
    echo "No ${INIT_CLAUDE_CONFIG}; skipping."
    return 0
  fi

  local pair name color
  for pair in "${SPEC_TYPE_LABEL_PAIRS[@]}"; do
    name="${pair%%:*}"
    color="${pair#*:}"

    if jq -e --arg name "$name" \
        'any((.labels // [])[]; (.name // "" | ascii_downcase) == ($name | ascii_downcase))' \
        "$INIT_CLAUDE_CONFIG" >/dev/null 2>&1; then
      echo "'${name}' already present in ${INIT_CLAUDE_CONFIG}."
      continue
    fi

    "$WRITE_LABEL_CONFIG" add "$INIT_CLAUDE_CONFIG" "${name}:${color}"
    echo "Added '${name}:${color}' to ${INIT_CLAUDE_CONFIG}."
  done
}

case "${1:-}" in
  config) cmd_config ;;
  run) cmd_run ;;
  *)
    echo "Usage: $0 {config|run}" >&2
    exit 1
    ;;
esac
