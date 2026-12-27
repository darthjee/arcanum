#!/usr/bin/env bash
# Shared constants/helpers for auto-fix-all's queue_<subcommand>_shell.sh
# scripts (queue_save_shell.sh, queue_next_shell.sh, queue_wait_next_shell.sh,
# queue_push_shell.sh, queue_pop_shell.sh, queue_empty_shell.sh,
# queue_list_shell.sh) — factored out of the old single queue.sh so none of
# the 7 scripts duplicate them.
#
# This file is meant to be SOURCED, not executed directly.

QUEUE_COMMON_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE_DIR=".claude/state"
QUEUE_FILE="${STATE_DIR}/auto-fix-all-queue.json"
# shellcheck disable=SC2034
# Read by _acquire_lock/_release_lock (lock.sh) in queue_pop_shell.sh and
# queue_push_shell.sh, which source this file
LOCK_FILE="${STATE_DIR}/auto-fix-all-queue.lock"

mkdir -p "$STATE_DIR"

# shellcheck source=../../arcanum/_lib/lock.sh
source "${QUEUE_COMMON_DIR}/../../arcanum/_lib/lock.sh"
# shellcheck source=../../arcanum/_lib/origin.sh
source "${QUEUE_COMMON_DIR}/../../arcanum/_lib/origin.sh"
# shellcheck source=../../arcanum/_lib/tags.sh
source "${QUEUE_COMMON_DIR}/../../arcanum/_lib/tags.sh"
# shellcheck source=../../arcanum/_lib/tag_mutate.sh
source "${QUEUE_COMMON_DIR}/../../arcanum/_lib/tag_mutate.sh"
# shellcheck source=../../arcanum/_lib/config_chain.sh
source "${QUEUE_COMMON_DIR}/../../arcanum/_lib/config_chain.sh"

# issue_blockers.sh shim (native-only "issue-blockers" command): the single
# place the "blocked by" satisfaction rule lives. The entry check below only
# consumes its SATISFIED= verdicts.
ISSUE_BLOCKERS_SH="${QUEUE_COMMON_DIR}/../../arcanum/_lib/issue_blockers.sh"

# Reads the queue array from QUEUE_FILE, or "[]" if absent/empty.
_read_queue() {
  if [[ -s "$QUEUE_FILE" ]]; then
    cat "$QUEUE_FILE"
  else
    echo "[]"
  fi
}

# _mark_enqueued <repo_path> <id...>
#   Best-effort: adds the 'enqueued' tag and removes the 'ready_for_work'/
#   'needs_input' tags (Ready for Work / Needs Input) from each given issue id.
#   The stage label ('created') is left untouched.
#   A failed mutation warns to stderr and does not block the caller — the
#   queue write itself has already happened by the time this runs.
_mark_enqueued() {
  local repo_path="$1"
  shift
  local repo_ref
  repo_ref=$(get_repo_ref "$repo_path")

  local id
  for id in "$@"; do
    tag_mutate_add_label "$id" "$repo_ref" enqueued \
      || echo "Warning: could not add 'enqueued' tag to issue #$id on $repo_ref" >&2
    tag_mutate_remove_label "$id" "$repo_ref" ready_for_work \
      || echo "Warning: could not remove 'ready_for_work' tag from issue #$id on $repo_ref" >&2
    tag_mutate_remove_label "$id" "$repo_ref" needs_input \
      || echo "Warning: could not remove 'needs_input' tag from issue #$id on $repo_ref" >&2
  done
}

# BLOCKERS_DIR / ACCEPTED_IDS are the state handed between _fetch_blockers and
# _filter_blocked (and on to the push/save scripts).
BLOCKERS_DIR=""
ACCEPTED_IDS=()

# _cleanup_blockers
#   Removes the per-id blocker output _fetch_blockers stashed.
_cleanup_blockers() {
  [[ -n "$BLOCKERS_DIR" ]] && rm -rf "$BLOCKERS_DIR"
  BLOCKERS_DIR=""
  return 0
}

# _fetch_blockers <repo_path> <id...>
#   Queue-entry check, step 1 (call it BEFORE _acquire_lock): runs
#   issue_blockers.sh once per id and stashes the stdout under BLOCKERS_DIR
#   (<id>.out). A fetch failure (exit != 0, or no STATUS=ok line) is stashed
#   as <id>.failed instead — "no blockers" is never assumed for an unknown
#   state. The reason issue_blockers.sh gives on stderr is discarded, so the
#   output stays byte-identical to the native entry check, which reports a
#   failed fetch only through the `could not fetch blockers` line.
_fetch_blockers() {
  local repo_path="$1"
  shift
  BLOCKERS_DIR=$(mktemp -d)
  trap _cleanup_blockers EXIT

  local id out
  for id in "$@"; do
    if out=$("$ISSUE_BLOCKERS_SH" "$repo_path" "$id" 2>/dev/null) \
        && grep -qx 'STATUS=ok' <<<"$out"; then
      printf '%s\n' "$out" > "${BLOCKERS_DIR}/${id}.out"
    else
      : > "${BLOCKERS_DIR}/${id}.failed"
    fi
  done
}

# _filter_blocked <repo_path> <push|save> <id...>
#   Queue-entry check, step 2 (call it UNDER the lock for push): applies the
#   auto-fix-all.queue.blocked_policy (refuse|warn, default refuse) to the
#   blockers _fetch_blockers stashed, in the given id order, and sets
#   ACCEPTED_IDS to the ids to write. Violation messages (prefixed with
#   "warning: " under warn) and fetch-failure notes are printed to stdout.
#
#   An unsatisfied blocker is still fine for entry when it is open, same-repo
#   and already ahead: in the queue (push only) or written earlier in this
#   same call. The satisfaction rule itself is NOT re-implemented here — it
#   comes from the SATISFIED= field of issue_blockers.sh.
#
#   Output must stay byte-identical to the native AutoFixAllQueue entry check.
_filter_blocked() {
  local repo_path="$1" mode="$2"
  shift 2

  local policy
  policy=$(config_chain_read "$repo_path" auto-fix-all queue.blocked_policy)
  policy="${policy//\"/}"
  [[ "$policy" == "warn" ]] || policy="refuse"

  # Space-delimited, so membership is a plain substring test on " <id> ".
  local ahead=" "
  if [[ "$mode" == "push" ]]; then
    local queued
    queued=$(_read_queue | jq -r '.[].id')
    ahead=" $(printf '%s' "$queued" | tr '\n' ' ') "
  fi

  local line_re='^BLOCKER=([^ ]*) STATE=([^ ]*) REASON=([^ ]*) SATISFIED=(yes|no)$'
  local id line b ref state reason msg violations n i
  ACCEPTED_IDS=()

  for id in "$@"; do
    if [[ -f "${BLOCKERS_DIR}/${id}.failed" || ! -f "${BLOCKERS_DIR}/${id}.out" ]]; then
      echo "could not fetch blockers of #${id}; pop time will check"
      ACCEPTED_IDS[${#ACCEPTED_IDS[@]}]="$id"
      ahead="${ahead}${id} "
      continue
    fi

    violations=()
    while IFS= read -r line; do
      [[ "$line" =~ $line_re ]] || continue
      [[ "${BASH_REMATCH[4]}" == "no" ]] || continue
      b="${BASH_REMATCH[1]}"
      state="${BASH_REMATCH[2]}"
      reason="${BASH_REMATCH[3]}"

      if [[ "$state" == "open" && "$b" != *"#"* && "$ahead" == *" ${b} "* ]]; then
        continue
      fi

      # A same-repo blocker is a bare number (shown as #n); a cross-repo one
      # already reads owner/repo#n.
      ref="$b"
      [[ "$b" == *"#"* ]] || ref="#${b}"

      if [[ "$state" == "open" && "$b" == *"#"* ]]; then
        msg="#${id} is blocked by ${ref}, which is outside this queue"
      elif [[ "$state" == "closed" ]]; then
        msg="#${id} is blocked by ${ref}, closed as ${reason//_/ }"
      else
        msg="#${id} is blocked by ${ref} — queue ${ref} first"
      fi
      violations[${#violations[@]}]="$msg"
    done < "${BLOCKERS_DIR}/${id}.out"

    n=${#violations[@]}
    if [[ "$policy" == "warn" ]]; then
      for ((i = 0; i < n; i++)); do
        echo "warning: ${violations[i]}"
      done
    elif (( n > 0 )); then
      for ((i = 0; i < n; i++)); do
        echo "${violations[i]}"
      done
      continue
    fi

    ACCEPTED_IDS[${#ACCEPTED_IDS[@]}]="$id"
    ahead="${ahead}${id} "
  done
}
