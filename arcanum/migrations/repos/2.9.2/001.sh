#!/usr/bin/env bash
# Migration 001 (next): unify the `Needs Input` label into `Question` on the
# repo's live GitHub labels, issues and PRs (issue #1152). The
# init-claude-config.json update is migration 002's job (that file is
# git-ignored, so it is per-checkout).
# See 001.md for a human-readable summary.
#
# Usage: 001.sh config
#        001.sh run

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../../_lib/origin.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../../_lib/origin.sh"

OLD_LABEL_NAME="Needs Input"
NEW_LABEL_NAME="Question"
NEW_LABEL_COLOR="5319e7"

cmd_config() {
  echo '{"skippable": false}'
}

# find_label <labels_text> <name>
#   Echoes the existing label matching <name> case-insensitively (GitHub
#   label names are unique case-insensitively), or nothing.
find_label() {
  grep -ixF "$2" <<< "$1" || true
}

cmd_run() {
  local repo_ref domain repo_path
  repo_ref="$(get_repo_ref ".")"
  domain="$(get_domain ".")"
  repo_path="$(get_repo_path ".")"

  # `gh api` takes no [host/]owner/repo ref: the host goes in --hostname.
  local host_args=()
  [[ "$domain" == "github.com" ]] || host_args=(--hostname "$domain")

  # `gh label list` caps at 30 labels by default, hence the explicit --limit.
  local labels
  labels="$(gh label list -R "$repo_ref" --limit 1000 --json name -q '.[].name')"

  local new_label
  new_label="$(find_label "$labels" "$NEW_LABEL_NAME")"

  if [[ -n "$new_label" ]]; then
    gh label edit "$new_label" -R "$repo_ref" --name "$NEW_LABEL_NAME" --color "$NEW_LABEL_COLOR" >/dev/null
    echo "Updated '${NEW_LABEL_NAME}' label on ${repo_ref}."
  else
    gh label create "$NEW_LABEL_NAME" -R "$repo_ref" --color "$NEW_LABEL_COLOR" >/dev/null
    echo "Created '${NEW_LABEL_NAME}' label on ${repo_ref}."
  fi

  local old_label
  old_label="$(find_label "$labels" "$OLD_LABEL_NAME")"

  if [[ -z "$old_label" ]]; then
    echo "No '${OLD_LABEL_NAME}' label on ${repo_ref}."
    return 0
  fi

  # The issues endpoint returns both issues and PRs; --paginate reads every
  # page, so no result cap cuts the list short.
  local encoded numbers
  encoded="$(jq -rn --arg name "$old_label" '$name | @uri')"
  if ! numbers="$(gh api ${host_args[@]+"${host_args[@]}"} --paginate \
      "repos/${repo_path}/issues?labels=${encoded}&state=all&per_page=100" \
      --jq '.[].number')"; then
    echo "Error: could not list the items labeled '${old_label}' on ${repo_ref}; label kept." >&2
    return 1
  fi

  local number failed=0
  while IFS= read -r number; do
    [[ -n "$number" ]] || continue
    if gh api ${host_args[@]+"${host_args[@]}"} -X POST \
        "repos/${repo_path}/issues/${number}/labels" \
        -f "labels[]=${NEW_LABEL_NAME}" </dev/null >/dev/null; then
      echo "Added '${NEW_LABEL_NAME}' to #${number}."
    else
      echo "Error: could not add '${NEW_LABEL_NAME}' to #${number} on ${repo_ref}." >&2
      failed=1
    fi
  done <<< "$numbers"

  if [[ "$failed" -ne 0 ]]; then
    echo "Error: not every item was relabeled; '${old_label}' label kept on ${repo_ref}. Rerun the migration." >&2
    return 1
  fi

  gh label delete "$old_label" -R "$repo_ref" --yes >/dev/null
  echo "Deleted '${old_label}' label from ${repo_ref}."
}

case "${1:-}" in
  config) cmd_config ;;
  run) cmd_run ;;
  *)
    echo "Usage: $0 {config|run}" >&2
    exit 1
    ;;
esac
