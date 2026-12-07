#!/usr/bin/env bash
# Migration 002 (next): create the five spec type labels (Spec Generation,
# Spec Enhancement, Spec Split, Spec Implementation, Spec Fold) on the
# repo's live GitHub labels if they are missing (issue #965). Create-only:
# an existing label (matched case-insensitively) is reused as is — never
# edited, recoloured or renamed. The init-claude-config.json upsert is
# migration 003's job (that file is git-ignored, so it is per-checkout).
# See 002.md for a human-readable summary.
#
# Usage: 002.sh config
#        002.sh run

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../../_lib/origin.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../../_lib/origin.sh"
# shellcheck source=../../../_lib/spec_type_labels.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../../_lib/spec_type_labels.sh"

cmd_config() {
  echo '{"skippable": true}'
}

cmd_run() {
  local repo_ref
  repo_ref="$(get_repo_ref ".")"

  # `gh label list` caps at 30 labels by default; without an explicit
  # --limit, an existing label beyond the first 30 would be missed and
  # `gh label create` would then fail on the existing name.
  local existing
  existing="$(gh label list -R "$repo_ref" --limit 1000 --json name -q '.[].name')"

  local pair name color
  for pair in "${SPEC_TYPE_LABEL_PAIRS[@]}"; do
    name="${pair%%:*}"
    color="${pair#*:}"

    # GitHub label names are unique case-insensitively, so match existing
    # names case-insensitively too (same logic as init-claude's
    # sync_labels.sh).
    if grep -qixF "$name" <<< "$existing"; then
      echo "'${name}' label already present on ${repo_ref}."
      continue
    fi

    gh label create "$name" -R "$repo_ref" --color "$color" >/dev/null
    echo "Created '${name}' label on ${repo_ref}."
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
