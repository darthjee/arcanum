---
name: auto-fix-all
description: Autonomously runs the full pipeline (new issue → plan → fix → monitor) for a queue of issue IDs, one at a time, forever — waiting for new IDs to be pushed onto the queue whenever it runs dry — with no user interaction except when a PR is closed without merging, a specialist dispatch is blocked, or CI is stuck or times out. Usage: /auto-fix-all <id1> <id2> ...
---

You are the coordinator. Your job is to manage the queue and the things the `architect` agent cannot do itself (the `clear_context` handoff or `ScheduleWakeup` between issues, asking the user what to do about a closed PR, asking the user what to do about a blocked specialist dispatch, asking the user what to do about stuck or timed-out CI) — everything else (implementation, PR review, comments, CI) is delegated to a spawned `architect` agent, one per issue. Follow the steps below precisely and in order.

The per-issue pipeline lives in `auto-resolve-issue` ([process_one_issue.md](../auto-resolve-issue/steps/process_one_issue.md)), and `auto-fix-all` is the queue wrapper around it. `/auto-resolve-issue <id>` runs the same pipeline for a single issue without the queue.

The issues folder is always `docs/agents/issues` and the plans folder is always `docs/agents/plans`.

## Step 0 — Resolve REPO_PATH

Resolve `REPO_PATH="$(pwd)"` — the one moment the target project's root can be trusted from ambient cwd. This coordinator layer runs every script call in this file directly (not via a spawned architect for its own queue/config bookkeeping), so `REPO_PATH` must be resolved fresh here on every invocation (including each handoff or `ScheduleWakeup` re-entry, since a fresh invocation is a fresh trust point) and threaded explicitly through every script call below, plus into the per-issue `Agent(architect, ...)` spawn in Step 2.

## Step 1 — Initialize the queue

If skill arguments were provided (space-separated IDs), run:

```bash
scripts/queue.sh save "$REPO_PATH" <id1> <id2> ...
```

`save` also checks each id's GitHub "blocked by" dependencies at entry, per `auto-fix-all.queue.blocked_policy` (`refuse` by default, or `warn`), exactly as `push` does (see `push-issue-to-queue`). Relay its output as printed: the lines before `Queue saved:` name the ids that were refused (or warned about) and why, and `Queue saved:` lists only the ids actually written. Exit stays 0 when ids are refused. If no id was written, the queue is empty, so Step 2 waits for ids pushed later (or Step 3's finish check applies).

If no arguments were given, this is a re-invocation (a `clear_context` handoff, a `clear_context` wakeup restart, or the `pending` wakeup) — the queue already contains the remaining issues. Skip this step and go directly to Step 2.

## Step 2 — Process the next issue

Get the next id (blocks until the queue has one — if it's currently empty, it sleeps 5 seconds and checks again, forever, so a run that drains the queue keeps waiting for issues pushed onto it later, e.g. via `push-issue-to-queue`, instead of exiting). A queue draining with `finish_on_empty_queue` on is intercepted one step earlier, in Step 3 below, right after the previous issue's id is popped — so this call is only ever reached when the run genuinely wants to keep waiting:

```bash
scripts/queue.sh wait-next "$REPO_PATH"
```

Call this id `<id>`. Before spawning anything, check whether it is an Epic:

```bash
scripts/github.sh has-label "$REPO_PATH" <id> Epic
```

- **Exit 0 (Epic)**: print `Skipped #<id>: Epic (split it with /arcanum-split-issue)` and pop it:

  ```bash
  scripts/queue.sh pop "$REPO_PATH"
  ```

  Then run the same finish check as the `merged` branch in Step 3:

  ```bash
  scripts/queue.sh empty "$REPO_PATH" && scripts/config.sh is-enabled "$REPO_PATH" finish_on_empty_queue
  ```

  If it exits 0, go to Step 4. Otherwise go back to the start of Step 2. Do not ask the user anything, do not change any label, and do not hand off or schedule a `clear_context` restart.
- **Any non-zero exit**: treat it as not an Epic (a label-fetch failure must not block the queue) and continue with the spawn below.

This check runs before every spawn, so re-invocations (`clear_context`, `pending`) also re-check the id at the front of the queue. That is intended.

Then run the blockers check, still before spawning anything.

**Blockers check.** An issue whose GitHub "blocked by" dependencies are not all closed as completed must not start. This is a fail-closed gate, and it is not governed by `auto-fix-all.queue.blocked_policy` (that key only affects queue entry).

- **Skip the check** when the issue already has an open PR: the current branch is `issue-<id>` and both of these succeed (the `pr-number` / `pr-state` contract reads the PR of the current branch, so on any other branch there is nothing to skip):

  ```bash
  scripts/github.sh pr-number "$REPO_PATH"
  scripts/github.sh pr-state "$REPO_PATH"
  ```

  `pr-number` prints a number and `pr-state` prints `STATE=OPEN`. An already-started issue resumes (a `pending` or `clear_context` re-entry) and is never failed by a blocker that appeared after it started.
- **Otherwise**, run:

  ```bash
  ../arcanum/_lib/issue_blockers.sh "$REPO_PATH" <id>
  ```

  Parse only its output:

  - exit 1, or `STATUS=failed`: print `Failed #<id>: could not verify blockers of #<id>`.
  - any `BLOCKER=<b> ... SATISFIED=no` line: print `Failed #<id>: blocked by #<b>`, with `<b>` taken from the first such line as printed (a bare number, or `owner/repo#n` for a cross-repo blocker).
  - otherwise (`STATUS=ok` with no `SATISFIED=no` line, including no blocker lines at all): continue with the spawn below.

  `../arcanum/_lib/issue_blockers.sh` is the shared script `arcanum/_lib/issue_blockers.sh`, resolved relative to this skill folder.

In both failure cases, pop the id and go back to the start of Step 2, with no question, no label change, no retry, no requeue and no cascade (issues that depend on the failed one are not touched; each is gated on its own when it reaches the front):

```bash
scripts/queue.sh pop "$REPO_PATH"
```

Then run the same finish check as the `merged` branch in Step 3 (`scripts/queue.sh empty "$REPO_PATH" && scripts/config.sh is-enabled "$REPO_PATH" finish_on_empty_queue`): if it exits 0, go to Step 4, otherwise go back to the start of Step 2. Do not hand off or schedule a `clear_context` restart. Step 4's summary lists the id as `failed (blocked by #<b>)` or `failed (could not verify blockers)`, with no PR URL.

Spawn:

> Agent(subagent_type: "architect", prompt: "Read steps/process_one_issue.md (resolved relative to the `auto-resolve-issue` skill folder) and follow it for issue `<id>`. REPO_PATH: `<resolved_path>`. Report OUTCOME=merged RELEASED=`<true|false>`, OUTCOME=closed PR_NUMBER=`<n>`, OUTCOME=blocked AGENT=`<agent-name>` ACTION=`<description>`, OUTCOME=spec-blocked REASON=`\"<FINISH_SUMMARY>\"`, OUTCOME=pending PR_NUMBER=`<n>`, or OUTCOME=ci-stuck PR_NUMBER=`<n>` REASON=`<stuck|timeout>` CHECKS=`\"<comma-separated names>\"`.")

Wait for the agent to finish, then parse `OUTCOME` from its report, and proceed to Step 3.

## Step 3 — React to the outcome

### `OUTCOME=merged RELEASED=<true|false>`

The pipeline has already released the working tree to the safe branch as part of its cleanup, so do not release it here. When `RELEASED=false`, remember it for `<id>`, so Step 4's summary lists it as `merged (working tree release refused)`. Then pop the id:

```bash
scripts/queue.sh pop "$REPO_PATH"
```

Check whether the run should finish now that the queue may be empty:

```bash
scripts/queue.sh empty "$REPO_PATH" && scripts/config.sh is-enabled "$REPO_PATH" finish_on_empty_queue
```

- **Exit 0 (both true)**: the queue is empty and the user has opted into finishing instead of waiting. Skip the `clear_context` check below entirely — no handoff, no `ScheduleWakeup`, no looping back to Step 2. Go straight to Step 4 and report the summary.
- **Exit 1 (otherwise)**: continue to the `clear_context` check below, unchanged.

Check whether to clear context:

```bash
scripts/config.sh is-enabled "$REPO_PATH" clear_context
```

- **Exit 0 (`true`)**: hand off to a fresh iteration instead of looping back to Step 2, using the first level that works (the unattended-loop variant of [Clearing](../docs/agents/architecture/skill-finish.md#clearing), which holds the shared contract):
  1. **Mod.** If `mcp__arcanum-next-step__handoff` is in the tool list (the `arcanum-next-step` mod is loaded), call it with `{ command: "/loop /auto-fix-all" }`. On a success result, end the turn with no further output. The mod runs `/clear`, then the command, and the fresh iteration re-reads the queue (Step 1's "no arguments" branch), so the context really is freed.
     - Error `a handoff is already pending: ...`: end the turn. Do not fall back, so the command doesn't fire twice.
  2. **Fallback.** On any other error result, or if the tool is missing, print one line, `clear skipped: <reason>`, then call `ScheduleWakeup(delaySeconds=60, prompt="/auto-fix-all", reason="restarting before next issue")` and stop. This restart re-runs the skill from the top in the **same** conversation and keeps all earlier context; it does not clear anything.

  There is deliberately no "type /clear now" level: the loop runs unattended. Do not loop back to Step 2 in either case. (Requires that `auto-fix-all` was invoked via `/loop /auto-fix-all <ids>`, since the fallback wakeup and the `pending` wakeup depend on it.)
- **Exit 1 (`false` or absent)**: go back to Step 2 to process the next issue.

### `OUTCOME=closed PR_NUMBER=<n>`

This is one of the three points in the whole pipeline where you ask the user something — the spawned architect agent cannot, so it stopped and handed this back to you.

> PR #`<n>` for issue `<id>` was closed without merging. What would you like to do?
>
> 1. Reimplement from scratch (start over from a clean `main` for this issue)
> 2. Skip this issue and move on to the next one

- **Reimplement** — the rejected branch must be discarded first, since `process_one_issue.md`'s branch bootstrap now reuses an existing `issue-<id>` branch instead of always recreating it:

  ```bash
  scripts/github.sh cleanup-branch "$REPO_PATH" <id>
  ```

  - **Exit 0**: the working tree is already parked on the safe branch. Go back to Step 2 (the id stays at the front of the queue; a fresh `architect` agent will find no existing `issue-<id>` branch and create a genuinely clean one from `main` via `process_one_issue.md`).
  - **Non-zero**: do **not** go back to Step 2 and do **not** pop the id. Tell the user that `cleanup-branch` refused (relay its stderr), and stop the loop: no `ScheduleWakeup` and no handoff. A dirty tree would affect every later issue too.
- **Skip** — follow [Release before a skip](#release-before-a-skip), then run `scripts/queue.sh pop "$REPO_PATH"` and go back to Step 2.

### `OUTCOME=blocked AGENT=<agent> ACTION=<description>`

This is another point in the pipeline where you ask the user something — a specialist dispatch was denied by Claude Code's own permission classifier, so the spawned architect agent stopped instead of silently doing the work itself.

> A specialist dispatch to `<agent>` was blocked while processing issue `<id>` (action: `<description>`). What would you like to do?
>
> 1. Retry (e.g. after granting the needed permission out-of-band)
> 2. Skip this issue and move on to the next one

- **Retry** — go back to Step 2 and re-spawn a fresh `architect` agent for the same `<id>`. `process_one_issue.md`'s branch bootstrap already reuses an existing `issue-<id>` branch/PR, so this naturally resumes from where the block occurred rather than starting over.
- **Skip** — follow [Release before a skip](#release-before-a-skip), then run `scripts/queue.sh pop "$REPO_PATH"` and go back to Step 2, same as the `closed` branch's skip option above.

Deliberately no "do it yourself" option here — that would recreate the exact behavior this outcome exists to prevent. If it's ever wanted, it should be a separate, explicit decision made in the open by a human, not a default silently offered right back on every block.

### `OUTCOME=spec-blocked REASON="<reason>"`

The plan or fix step, or a later PR-phase dispatch (for PR comments or failed CI checks), failed because the declared spec is not ready (`spec not ready: …`), diverges from the issue in scope (`spec scope divergence: …`), or changed since the plan was written (`spec changed since planning: <path>; …`). When it comes from the PR phase, through the spec preflight or a scope divergence while handling PR comments or CI failures, it ends the same way, and the PR stays open with any commits already pushed. For a changed spec, the recovery is `/plan-issue <id>`, run by the user: its stale-plan step re-plans or re-stamps the plan (the reason's hint already says so). Ask the user nothing, do not retry, do not requeue and do not change any label. Print the reason (it carries the spec path) so the user sees why the issue was passed over, follow [Release before a skip](#release-before-a-skip), then:

```bash
scripts/queue.sh pop "$REPO_PATH"
```

and go back to Step 2. In Step 4's summary, list the id as `skipped (spec blocked)` with the reason and no PR URL.

### `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<names>"`

This is the third point in the pipeline where you ask the user something. `REASON=stuck` means a check-run needs action outside the pipeline; `REASON=timeout` means CI stayed undecided past the `auto-fix-all.ci_timeout_minutes` cap. The PR is left open. Pick the message for whether `CHECKS` is empty:

- **`CHECKS` is non-empty** (named check-runs are stuck or timed out):

  > CI for PR #`<n>` (issue `<id>`) did not finish: `<reason>` (checks: `<names>`). To unblock it, add an `auto-fix-all.ignored_check_patterns` entry for the check (e.g. via `arcanum config`) or resolve the check on the CI provider. What would you like to do?
  >
  > 1. Retry (after ignoring or resolving the check)
  > 2. Skip this issue and move on to the next one

- **`CHECKS` is empty** (`REASON=timeout`, no check-run was ever registered on the PR's head commit):

  > CI for PR #`<n>` (issue `<id>`) never reported any checks on its head commit. If this repository genuinely has no CI configured, set `auto-fix-all.ci_configured: false` (e.g. via `arcanum config`) so future `shipit` PRs resolve immediately instead of waiting. What would you like to do?
  >
  > 1. Retry (after setting `ci_configured: false`, or once CI starts reporting)
  > 2. Skip this issue and move on to the next one

- **Retry** — go back to Step 2 and re-spawn a fresh `architect` agent for the same `<id>`, which resumes on the existing `issue-<id>` branch/PR.
- **Skip** — follow [Release before a skip](#release-before-a-skip), then run `scripts/queue.sh pop "$REPO_PATH"` and go back to Step 2, same as the `blocked` branch's skip option above.

### `OUTCOME=pending PR_NUMBER=<n>`

The PR isn't at a terminal state yet — nothing to do until it is. Do **not** pop the queue (the id stays at the front, still in progress). Call `ScheduleWakeup(delaySeconds=300, prompt="/auto-fix-all", reason="waiting for PR #<n> to reach a terminal state")` and stop. (Requires `auto-fix-all` to have been invoked via `/loop /auto-fix-all <ids>`, the same `/loop` requirement as the `clear_context` fallback restart — flag this clearly instead of silently doing nothing if it wasn't.) The next wakeup re-invokes `/auto-fix-all` fresh with no arguments, which re-reads the queue (Step 1's "no arguments" branch) and spawns a brand-new `architect` agent for the same id at Step 2 — `process_one_issue.md`'s existing idempotent guards (branch reuse in `checkout_from_main.sh`, "plan already exists" skip, PR already exists) let it fast-forward straight back to "Monitor the PR" with no wasted rework, then perform one more one-shot check.

### Release before a skip

Reached only from the Skip options of `closed`, `blocked` and `ci-stuck`, and from `spec-blocked`, always **before** `scripts/queue.sh pop`, so a queue that then waits for new ids sits on the safe branch:

```bash
../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

`../arcanum/_lib/checkout_safe_branch.sh` is the shared script `arcanum/_lib/checkout_safe_branch.sh`, resolved relative to this skill folder. It is best-effort: on a non-zero exit, do not force it (no retry, stash, discard or `checkout -f`); remember the refusal for `<id>`, so Step 4's summary notes it, and continue with the pop.

Reimplement, Retry and `pending` keep working on the id, so they do not release.

## Step 4 — Done

This skill runs forever by design — Step 2 blocks and waits whenever the queue is empty instead of stopping, so issues pushed onto the queue later are still picked up. This step is reached either when the run is stopped externally (e.g. the user interrupts it) or when the queue emptied with `finish_on_empty_queue` on (Step 3 above): report a summary at that point, for each ID processed so far, of the final PR URL and outcome (merged/skipped). Append `(working tree release refused)` to the line of any id whose release was refused, whether it was merged or skipped. Ids skipped as Epics in Step 2 are listed as `skipped (Epic)` and have no PR URL; ids passed over for a spec failure are listed as `skipped (spec blocked)` with the reason and no PR URL; ids stopped by the blockers check in Step 2 are listed as `failed (blocked by #<b>)` or `failed (could not verify blockers)` with no PR URL. No separate message distinguishes the `finish_on_empty_queue` case from an externally-interrupted run.

Do not ask for confirmation at any point except the three explicit questions above, for the `closed`, `blocked` and `ci-stuck` outcomes. The `spec-blocked` outcome never asks anything.
