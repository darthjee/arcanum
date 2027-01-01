# scripter Plan: Unify the "Needs Input" label into "Question"

Main plan: [plan.md](plan.md)

## Shared contracts

See [plan.md](plan.md#shared-contracts): all of it applies to the shell side.

## Implementation Steps

### Step 1 — Shell rename and label sync
Remove `needs_input` from `arcanum/_lib/tags.sh`. Use `question` in `queue_common.sh` and in the rewrite blocker list of `monitor_issues_shell.sh`, and reword its `question` log message and comments. Remove `Needs Input:d93f0b` from `DEFAULT_LABEL_PAIRS`. Make `sync_labels_shell.sh` skip a `needs input` entry.

### Step 2 — Migrations
Write `next/001.sh` + `001.md`, `next/002.sh` + `002.md` and `next/migrations.json`, following the `2.8.0` shape. Both are idempotent.

001 (`config` prints `{"skippable": false}`):
1. Find a label named `question` case-insensitively (`gh label list --limit 1000`). Edit it to name `Question`, color `5319e7`; else create it.
2. Find `Needs Input` case-insensitively. If absent, exit 0.
3. List every issue and PR carrying it, open and closed, with full pagination (`gh api --paginate` on `repos/<owner>/<repo>/issues?labels=...&state=all`). Add `Question` to each, attempting all of them even after a failure. Handle the repo ref / host the way `get_repo_ref` returns it.
4. Delete `Needs Input` only if the listing and every relabel succeeded; otherwise exit non-zero.

002: no config file means skip. Remove every `needs input` entry (case-insensitive) and add `Question:5319e7` unless a `question` entry exists (case-insensitive, left as is), through `init-claude/scripts/write_label_config.sh`.

## Files to Change
- `arcanum/_lib/tags.sh`
- `auto-fix-all/scripts/queue_common.sh`
- `monitor-issues/scripts/monitor_issues_shell.sh`
- `init-claude/scripts/lib/label_config.sh`
- `init-claude/scripts/sync_labels_shell.sh`
- `arcanum/migrations/repos/next/` (new entries and manifest)

## Notes
- Released migrations, including `2.8.0`, stay unchanged.
