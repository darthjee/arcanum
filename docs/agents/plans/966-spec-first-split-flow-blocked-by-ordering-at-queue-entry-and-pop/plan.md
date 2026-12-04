# Plan: Spec-first split flow: "blocked by" ordering at queue entry and pop

Issue: [966-spec-first-split-flow-blocked-by-ordering-at-queue-entry-and-pop.md](../../issues/966-spec-first-split-flow-blocked-by-ordering-at-queue-entry-and-pop.md)

## Overview

Add a native-only, read-only `issue-blockers` command that lists an issue's GitHub "blocked by" dependencies, along with a `SATISFIED=` verdict for each. Then enforce it in two places. At queue entry (`queue.sh push` and `queue.sh save`), the `auto-fix-all.queue.blocked_policy` key (`refuse` | `warn`) decides what happens. Before an issue starts, a gate in `auto-fix-all` and `auto-resolve-issue` fails closed and has no setting. No dependency edges are created.

## Agents involved

- [shared](shared.md) — registers the config key.
- [node](node.md) — `IssueBlockers` command, `IssueClient` method, `AutoFixAllQueue` push/save entry check, and specs.
- [scripter](scripter.md) — `arcanum/_lib/issue_blockers.sh` shim, `migration-status.json` entry, and the shell `queue_push_shell.sh` / `queue_save_shell.sh` entry check.
- [skill-writer](skill-writer.md) — the start gate in `auto-fix-all/SKILL.md` and `auto-resolve-issue/SKILL.md`, and the `push-issue-to-queue/SKILL.md` prose.

Coordinator (architect) work, done directly: amend `docs/agents/specs/spec-first-split-flow/ordering.md` with the key, its default, that `pop` is outside the key, that `save` is an entry path, and the open-PR skip of the gate. Add `issue-blockers` to the native-only list in `docs/agents/architecture/script-engine.md` and to `docs/agents/architecture/entrypoint-migration-status.md`.

## Shared contracts

### `issue-blockers` command

- Dispatch name: `issue-blockers`. Native module: `core/lib/commands/shared/IssueBlockers.js`, registered in `core/lib/core/commands.js` as `{ module: 'commands/shared/IssueBlockers.js', method: 'run', context: 'repo' }`.
- Shim: `arcanum/_lib/issue_blockers.sh <repo_path> <id>`, which runs `engine_dispatch "$REPO_PATH" issue-blockers "" --native-only --needs=global-config,gh HOME -- "$REPO_PATH" "$@"` (same shape as `spec_resolve.sh`).
- `arcanum/_lib/migration-status.json`: `"issue-blockers": "docker"`.
- REST call: `GET /repos/{owner}/{repo}/issues/{id}/dependencies/blocked_by`, read-only.
- stdout, one line per blocker in GitHub's order, then a status line:

  ```text
  BLOCKER=<n|owner/repo#n> STATE=<open|closed> REASON=<completed|not_planned|duplicate|reopened|> SATISFIED=<yes|no>
  STATUS=ok
  ```

  - `BLOCKER` is a bare number when the blocker is in the same repo, or `owner/repo#n` when it is cross-repo (decided by comparing the blocker's `repository.full_name` with the resolved repo).
  - `REASON` is the blocker's `state_reason`, or empty when it is null.
  - `SATISFIED=yes` only when `STATE=closed` and `REASON=completed`.
  - Exit 0.
- On any fetch failure (no repo ref, no token, HTTP error): stdout is exactly `STATUS=failed`, the reason goes to stderr, exit 1. "No blockers" is never reported for an unknown state.

### Config key

- `auto-fix-all.queue.blocked_policy` in `shared/lib/config/keys.json`: a string enum `refuse` | `warn`, default `refuse`, tiers `["global", "local"]`.
- Shell reads it through the existing config chain. Native reads it through the existing key-registry config reader.

### Entry-check output (push and save; byte-identical in shell and native)

For each id in the given order, after the existing Epic filtering that lives in the skill:

- If the fetch failed, print `could not fetch blockers of #<id>; pop time will check` and accept the id.
- For each blocker with `SATISFIED=no`:
  - It is satisfied for entry when it is `STATE=open`, same-repo, and already in the queue (push only) or earlier in the same call.
  - Otherwise it is a violation. The message is chosen as follows:
    - cross-repo and open: `#<id> is blocked by owner/repo#n, which is outside this queue`
    - closed, not completed: `#<id> is blocked by #<b>, closed as <reason with _ replaced by a space>`
    - otherwise: `#<id> is blocked by #<b> — queue #<b> first`
- `refuse`: an id with any violation is not written. Each violation message goes to stdout before the final line.
- `warn`: the id is written. The same messages are printed, each prefixed with `warning: `.
- The final line is `Pushed: <written ids>` (or `Queue saved: <written ids>`), listing only the ids actually written. When none are written, the line is printed with an empty list and nothing is written to the queue.
- Exit 0. Exit 1 only for no ids or a lock failure (unchanged).
- `_mark_enqueued` / `IssueTagger#markEnqueued` runs only for the written ids.
- All blockers are fetched before the lock is acquired. Under the lock: read the queue, compute "ahead", write.

### Start gate (skill prose; both coordinators)

- Skip the gate when the issue already has an open PR: `auto-fix-all/scripts/github.sh pr-number "$REPO_PATH" <id>` prints a number and `pr-state` is `OPEN` (use whatever the existing pr-number/pr-state contract returns).
- Otherwise run `arcanum/_lib/issue_blockers.sh "$REPO_PATH" <id>`:
  - exit 1 / `STATUS=failed` → fail with `could not verify blockers of #<id>`
  - any `SATISFIED=no` line → fail with `blocked by #<b>` (the first such blocker, as printed)
  - otherwise → continue to the spawn.
