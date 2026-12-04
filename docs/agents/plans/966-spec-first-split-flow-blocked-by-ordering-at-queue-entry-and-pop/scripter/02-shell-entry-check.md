# Shell entry check in push/save

Add a shared helper to `auto-fix-all/scripts/queue_common.sh`, e.g. `_filter_blocked <repo_path> <mode push|save> <ids...>`:

1. Before `_acquire_lock`, call `arcanum/_lib/issue_blockers.sh "$REPO_PATH" <id>` for every id, and stash the output per id (exit 1 marks a fetch failure).
2. Read the policy through the existing config chain (`auto-fix-all.queue.blocked_policy`, default `refuse`).
3. Under the lock: seed `ahead` from `_read_queue` (push) or empty (save), then walk ids applying the rule and the exact messages from plan.md. Set `ACCEPTED_IDS` and print the messages.

`queue_push_shell.sh` / `queue_save_shell.sh` then write only `ACCEPTED_IDS`, print `Pushed:` / `Queue saved:` with them, and call `_mark_enqueued` only with them. Output and ordering must match node's native implementation byte for byte.

## Files to Change
- `auto-fix-all/scripts/queue_common.sh` — helper.
- `auto-fix-all/scripts/queue_push_shell.sh` — use the helper.
- `auto-fix-all/scripts/queue_save_shell.sh` — use the helper.
- `auto-fix-all/scripts/queue.sh` — header comment: push/save now read dependencies.
