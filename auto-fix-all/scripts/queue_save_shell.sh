#!/usr/bin/env bash
# Shell implementation of the "auto-fix-all-queue-save" migrated
# entrypoint — invoked by queue.sh's engine_dispatch shim. Overwrites the
# queue with the given IDs, then best-effort tags the affected issues as
# enqueued. Before writing, each id's GitHub "blocked by" dependencies are
# fetched (issue_blockers.sh) and the auto-fix-all.queue.blocked_policy
# (refuse|warn) decides which ids are written — see
# _fetch_blockers/_filter_blocked in queue_common.sh. Only the written ids
# are listed in `Queue saved:` and tagged as enqueued; when none is written
# the queue file is left untouched.
# Usage: queue_save_shell.sh <repo_path> <id...>
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=queue_common.sh
source "${SCRIPT_DIR}/queue_common.sh"

REPO_PATH="${1:?Usage: $0 <repo_path> <id...>}"
shift

if [[ $# -eq 0 ]]; then
  echo "Error: save requires at least one ID" >&2
  exit 1
fi
SAVE_IDS=("$@")
_fetch_blockers "$REPO_PATH" "${SAVE_IDS[@]}"
_filter_blocked "$REPO_PATH" save "${SAVE_IDS[@]}"
if [[ ${#ACCEPTED_IDS[@]} -gt 0 ]]; then
  printf '%s\n' "${ACCEPTED_IDS[@]}" | jq -R '{id: .}' | jq -s '.' > "$QUEUE_FILE"
fi
echo "Queue saved: ${ACCEPTED_IDS[*]:-}"
if [[ ${#ACCEPTED_IDS[@]} -gt 0 ]]; then
  _mark_enqueued "$REPO_PATH" "${ACCEPTED_IDS[@]}"
fi
