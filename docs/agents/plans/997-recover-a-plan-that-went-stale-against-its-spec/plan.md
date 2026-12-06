# Plan: Recover a plan that went stale against its spec

Issue: [997-recover-a-plan-that-went-stale-against-its-spec.md](../../issues/997-recover-a-plan-that-went-stale-against-its-spec.md)

## Overview

`/plan-issue <id>` gets a supported way to recover a plan that the fix-step preflight blocks with `spec changed since planning:`. Before resolving paths, `plan-issue` checks out `issue-<id>` when that branch exists. When the plan exists and is stale, it runs a new host-only native command, `plan-recovery`. The command shows the spec diff since the plan's last commit and offers re-plan, re-stamp (same-hub revision change only), keep or chat, and it carries out re-plan and re-stamp itself. The preflight hint now points to `/plan-issue <id>`. `auto-plan-issue` and the orchestrators are unchanged.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### 1. `plan-recovery` command (node implements, scripter shims, skill-writer consumes)

- Command name `plan-recovery`, registered in `core/lib/core/commands.js` as `{ module: 'commands/shared/PlanRecovery.js', method: 'run', context: 'repo' }`.
- Shim `arcanum/_lib/plan_recovery.sh`, dispatched `--native-only --needs=global-config,gitconfig,gh HOME`, and `arcanum/_lib/migration-status.json` status `"plan-recovery": "host-only"` (it needs the real `/dev/tty`, like `spec-dialogue`).
- Usage: `plan_recovery.sh <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]`. `<plan_dir>` is repo-relative, as `resolve_plan_paths.sh` prints `PLAN_DIR`. The action flags are mutually exclusive.
- Staleness comes from `SpecPreflight` in-process. The plan is stale exactly when `PREFLIGHT=fail` with a summary starting `spec changed since planning:`. `KIND=revision` means preflight row 6c: same hub, drift `changed`. Any other stale row (3, 4, 5, 6d) is `KIND=hub`. A `spec not ready:` verdict is not stale here, because the spec dialogue that runs before already handled it.
- **No flag** (the menu):
  - Not stale: print `STALE=false` and exit `0`, with no prompt.
  - Stale with a TTY: print the summary and the spec diff on the TTY, then the menu. The options are `replan`, `restamp` (only when `KIND=revision`), `keep` and `chat`. On a choice, carry out the action and exit `0`; the output is in "Output lines" below. `chat` exits `3` with `STALE=true`, `KIND=`, `CHOICE=chat`.
  - Stale with no TTY: exit `4` and print `STALE=true`, `KIND=<revision|hub>`, `FALLBACK=chat`, one `MESSAGE=<line>` per summary line, and one `OPTION=<id>` per offered option, in menu order.
- **`--diff`**: print the spec diff only (raw `git diff` text, exit `0`), so the skill can show it on the no-TTY path. When there is no baseline, print one line, `no baseline: the plan was never committed`.
- **`--restamp`**: rewrite every column-0 `Spec revision: \`sha256:<hex>\`` line in the top-level `<plan_dir>/*.md` files with the current revision (the same value as `spec_drift.sh --stamp <hub>`). Exit `2` (rejected) unless stale with `KIND=revision`.
- **`--replan`**: remove everything inside `<plan_dir>` and leave the empty directory, which matches what `resolve_plan_paths.sh` leaves for a new plan. Exit `2` (rejected) unless stale.
- **Output lines** (exit `0`, menu choice or action flag): `STALE=true`, `KIND=<kind>` and `CHOICE=<replan|restamp|keep>`. Add `RESTAMPED=<repo-relative path>` per rewritten file and `REVISION=<sha256:...>` for `restamp`, or `REMOVED=<plan_dir>` for `replan`.
- **Other exits:** `1` for a usage error or failure (`arcanum: <message>` on stderr), `130` for SIGINT.
- **Diff baseline:** `git log -1 --format=%H -- <plan_dir>`. The diff is `git diff <baseline> -- <files>`, where the files are the current hub and its parts plus, when it differs, the plan's hub. It covers uncommitted edits. With no baseline, there is no diff.

### 2. `checkout_from_main.sh --if-exists` (node: native side; scripter: shell twin and shim usage)

- `checkout_from_main.sh <repo_path> <id> [--if-exists]`.
- With `--if-exists`, after `git fetch origin`, when neither `refs/heads/issue-<id>` nor `refs/remotes/origin/issue-<id>` exists, it prints `BRANCH=issue-<id>` and `STATUS=absent`, exits `0` and does nothing else. Otherwise it behaves exactly as without the flag (`STATUS=ok|conflict`).
- The shell twin and the native command must stay in parity.

### 3. Preflight hint (node)

The `<hint>` in `spec changed since planning: <hub><hint>` becomes `; run /plan-issue <issue_id> to re-plan or re-stamp`. Only the text after the prefix changes. The verdict rows and the prefixes are unchanged.
