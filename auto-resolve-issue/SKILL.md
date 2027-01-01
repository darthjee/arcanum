---
name: auto-resolve-issue
description: Autonomously takes one issue through the full pipeline (new issue → plan → fix → PR → monitor → merge), rescheduling itself via ScheduleWakeup while the PR is pending (run it via /loop). Asks the user only when the PR is closed without merging, a specialist dispatch is blocked, or CI is stuck or times out. Usage: /auto-resolve-issue <id> or /auto-resolve-issue #<id>
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - file.read_write
  - git.operations
  - github.operations
  - config.resolve
  - subagent.dispatch
  - subagent.parallel
  - user.structured_choice
  - permission.prompt
  - permission.allowlist
  - unattended.loop
  - unattended.reentry
---

You are the coordinator. Your job is the things the `architect` agent cannot do itself (`ScheduleWakeup` while the PR is pending, asking the user what to do about a closed PR, asking the user what to do about a blocked specialist dispatch, asking the user what to do about stuck or timed-out CI). Everything else (implementation, PR review, comments, CI) is delegated to a spawned `architect` agent. Follow the steps below precisely and in order.

This is the single-issue form of `auto-fix-all`: the same per-issue pipeline, with no queue. The issues folder is always `docs/agents/issues` and the plans folder is always `docs/agents/plans`.

No script lives in this skill folder. `../auto-fix-all/scripts/github.sh` is the `auto-fix-all` skill folder's `scripts/github.sh`, `../arcanum/_lib/finish_report.sh` is the shared report script, and `../arcanum/_lib/checkout_safe_branch.sh` is the shared safe-branch release script; all paths are relative to this (`auto-resolve-issue`) skill folder.

## Step 1 — Resolve REPO_PATH

Resolve `REPO_PATH="$(pwd)"`, the one moment the target project's root can be trusted from ambient cwd. Resolve it fresh on every invocation, including each `ScheduleWakeup` re-entry, since a fresh invocation is a fresh trust point. Thread it explicitly through every script call below and into the `Agent(architect, ...)` spawn in Step 4.

## Step 2 — Parse the issue id

Take `<id>` from the skill arguments. Accept both `99` and `#99` (strip a leading `#`).

If no id was given, end with the closing report (Step 6) using `--status failed --summary "No issue id given. Usage: /auto-resolve-issue <id>"`.

## Step 3 — Epic and blockers checks

### Epic check

```bash
../auto-fix-all/scripts/github.sh has-label "$REPO_PATH" <id> Epic
```

- **Exit 0 (Epic)**: do not spawn anything and ask nothing. End with the closing report (Step 6) using `--status declined --summary "Issue #<id> is an Epic; split it with /arcanum-split-issue <id>." --issue <id>`.
- **Any non-zero exit**: treat it as not an Epic (a label-fetch failure must not block the run) and continue to the blockers check below.

### Blockers check

An issue whose GitHub "blocked by" dependencies are not all closed as completed must not start. This is a fail-closed gate with no setting, and it is not governed by `auto-fix-all.queue.blocked_policy` (that key only affects queue entry).

- **Skip the check** when the issue already has an open PR: the current branch is `issue-<id>` and both of these succeed (the `pr-number` / `pr-state` contract reads the PR of the current branch, so on any other branch there is nothing to skip):

  ```bash
  ../auto-fix-all/scripts/github.sh pr-number "$REPO_PATH"
  ../auto-fix-all/scripts/github.sh pr-state "$REPO_PATH"
  ```

  `pr-number` prints a number and `pr-state` prints `STATE=OPEN`. A `ScheduleWakeup` re-entry of an already-started issue is never failed by a blocker that appeared after it started.
- **Otherwise**, run:

  ```bash
  ../arcanum/_lib/issue_blockers.sh "$REPO_PATH" <id>
  ```

  Parse only its output:

  - exit 1, or `STATUS=failed`: end with the closing report (Step 6) using `--status failed --summary "could not verify blockers of #<id>; not started." --issue <id>`.
  - any `BLOCKER=<b> ... SATISFIED=no` line: end with the closing report (Step 6) using `--status failed --summary "Issue #<id> blocked by #<b>; not started." --issue <id>`, with `<b>` taken from the first such line as printed (a bare number, or `owner/repo#n` for a cross-repo blocker).
  - otherwise (`STATUS=ok` with no `SATISFIED=no` line, including no blocker lines at all): continue to Step 4.

On failure, do not spawn anything, do not call `ScheduleWakeup`, do not change any label and ask nothing.

## Step 4 — Spawn the architect

Before spawning (also on every Retry or Reimplement), run:

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-resolve-issue subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and end with the closing report (Step 6) using `--status failed --summary "<diagnostic>" --issue <id>`.

> Agent(subagent_type: "architect", prompt: "Read steps/process_one_issue.md (resolved relative to the `auto-resolve-issue` skill folder) and follow it for issue `<id>`. REPO_PATH: `<resolved_path>`. Report OUTCOME=merged RELEASED=`<true|false>`, OUTCOME=closed PR_NUMBER=`<n>`, OUTCOME=blocked AGENT=`<agent-name>` ACTION=`<description>`, OUTCOME=spec-blocked REASON=`\"<FINISH_SUMMARY>\"`, OUTCOME=pending PR_NUMBER=`<n>`, or OUTCOME=ci-stuck PR_NUMBER=`<n>` REASON=`<stuck|timeout>` CHECKS=`\"<comma-separated names>\"`.")

Wait for the agent to finish, then parse `OUTCOME` from its report and proceed to Step 5.

## Step 5 — React to the outcome

### `OUTCOME=merged RELEASED=<true|false>`

The PR number is not part of this outcome. Resolve it if you don't already have it from an earlier outcome of this run:

```bash
../auto-fix-all/scripts/github.sh pr-number "$REPO_PATH"
```

End with the closing report (Step 6) using `--status success --summary "Issue #<id> resolved; PR merged." --issue <id> --pr <n>`. No next-step offer.

The pipeline has already released the working tree to the safe branch as part of its cleanup, so do not release it here. When `RELEASED=false`, use `--summary "Issue #<id> resolved; PR merged; working tree release refused (uncommitted tracked changes)."` instead.

### `OUTCOME=pending PR_NUMBER=<n>`

Before rescheduling, run:

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-resolve-issue unattended.loop unattended.reentry
```

On a non-zero exit, do not call `ScheduleWakeup`: relay the `DIAGNOSTIC=` lines (or the error) and end with the closing report (Step 6) using `--status failed --summary "<diagnostic>" --issue <id> --pr <n>`.

The PR isn't at a terminal state yet. Call `ScheduleWakeup(delaySeconds=300, prompt="/auto-resolve-issue <id>", reason="waiting for PR #<n> to reach a terminal state")` and stop. This is not an exit: print no closing report.

`ScheduleWakeup` only works when the skill was invoked as `/loop /auto-resolve-issue <id>`. If it wasn't, say so plainly to the user (PR #`<n>` is still pending; re-run as `/loop /auto-resolve-issue <id>` to keep monitoring it) instead of silently doing nothing.

Each wakeup re-enters this skill fresh from Step 1 and spawns a brand-new `architect` at Step 4. The idempotent guards in `process_one_issue.md` (branch reuse in `checkout_from_main.sh`, "plan already exists" skip, PR already exists) fast-forward it straight back to "Monitor the PR" for one more one-shot check.

### Before asking the user

Before asking any of the three questions below (`closed`, `blocked`, `ci-stuck`), run:

```bash
../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-resolve-issue user.structured_choice
```

On a non-zero exit, do not ask: relay the `DIAGNOSTIC=` lines (or the error) and end with the closing report (Step 6) using `--status failed --summary "<diagnostic>" --issue <id>` (plus `--pr <n>` when known).

### `OUTCOME=closed PR_NUMBER=<n>`

This is one of the three points where you ask the user something. The spawned architect cannot, so it stopped and handed this back to you. Ask with `AskUserQuestion`:

> PR #`<n>` for issue `<id>` was closed without merging. What would you like to do?
>
> 1. Reimplement from scratch (start over from a clean `main` for this issue)
> 2. Stop

- **Reimplement**: discard the rejected branch first, since `process_one_issue.md`'s branch bootstrap reuses an existing `issue-<id>` branch instead of always recreating it:

  ```bash
  ../auto-fix-all/scripts/github.sh cleanup-branch "$REPO_PATH" <id>
  ```

  - **Exit 0**: the working tree is already parked on the safe branch. Go back to Step 4. The fresh `architect` finds no `issue-<id>` branch and creates a clean one from `main`.
  - **Non-zero**: do **not** go back to Step 4, because the branch bootstrap would reuse the rejected `issue-<id>`. Relay the stderr of `cleanup-branch` to the user, then end with the closing report (Step 6) using `--status failed --summary "cleanup-branch refused for issue #<id> (uncommitted changes to tracked files?); Reimplement not started." --issue <id> --pr <n>`.
- **Stop**: end with the closing report (Step 6) using `--status declined --summary "PR #<n> for issue #<id> was closed without merging; stopped." --issue <id> --pr <n>`.

### `OUTCOME=blocked AGENT=<agent> ACTION=<description>`

This is another point where you ask the user something. A specialist dispatch was denied by Claude Code's own permission classifier, so the spawned architect stopped instead of silently doing the work itself. Ask with `AskUserQuestion`:

> A specialist dispatch to `<agent>` was blocked while processing issue `<id>` (action: `<description>`). What would you like to do?
>
> 1. Retry (e.g. after granting the needed permission out-of-band)
> 2. Stop

- **Retry**: go back to Step 4. `process_one_issue.md`'s branch bootstrap reuses the existing `issue-<id>` branch/PR, so this resumes from where the block occurred.
- **Stop**: end with the closing report (Step 6) using `--status declined --summary "Dispatch to <agent> blocked (<description>); stopped." --issue <id>`.

Deliberately no "do it yourself" option, same as `auto-fix-all`: that would recreate the exact behavior this outcome exists to prevent.

### `OUTCOME=spec-blocked REASON="<reason>"`

The plan or fix step, or a later PR-phase dispatch (for PR comments or failed CI checks), failed because the declared spec is not ready (`spec not ready: …`), diverges from the issue in scope (`spec scope divergence: …`), or changed since the plan was written (`spec changed since planning: <path>; …`). When it comes from the PR phase, through the spec preflight or a scope divergence while handling PR comments or CI failures, it ends the same way, and the PR stays open with any commits already pushed. For a changed spec, the recovery is `/plan-issue <id>`, run by the user: its stale-plan step re-plans or re-stamps the plan (the reason's hint already says so). Ask the user nothing, do not retry and do not change any label. End with the closing report (Step 6) using `--status failed --summary "<reason>" --issue <id>`, so the reason, with the spec path, reaches the user.

### `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<names>"`

This is the third point where you ask the user something. `REASON=stuck` means a check-run needs action outside the pipeline; `REASON=timeout` means CI stayed undecided past the `auto-fix-all.ci_timeout_minutes` cap. The PR is left open. Ask with `AskUserQuestion`, picking the message for whether `CHECKS` is empty:

- **`CHECKS` is non-empty** (named check-runs are stuck or timed out):

  > CI for PR #`<n>` (issue `<id>`) did not finish: `<reason>` (checks: `<names>`). To unblock it, add an `auto-fix-all.ignored_check_patterns` entry for the check (e.g. via `arcanum config`) or resolve the check on the CI provider. What would you like to do?
  >
  > 1. Retry (after ignoring or resolving the check)
  > 2. Stop

- **`CHECKS` is empty** (`REASON=timeout`, no check-run was ever registered on the PR's head commit):

  > CI for PR #`<n>` (issue `<id>`) never reported any checks on its head commit. If this repository genuinely has no CI configured, set `auto-fix-all.ci_configured: false` (e.g. via `arcanum config`) so future `shipit` PRs resolve immediately instead of waiting. What would you like to do?
  >
  > 1. Retry (after setting `ci_configured: false`, or once CI starts reporting)
  > 2. Stop

- **Retry**: go back to Step 4. The fresh `architect` resumes on the existing `issue-<id>` branch/PR.
- **Stop**: end with the closing report (Step 6) using `--status declined --summary "CI <reason> on PR #<n> for issue #<id>; stopped." --issue <id> --pr <n>`.

## Step 6 — Closing report

Every exit of this skill (the `success`, `declined` and `failed` paths above) ends with the closing report below.

First, on the non-success exits, release the working tree to the configured safe branch:

```bash
../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

The release applies to:

- `declined`: Stop after `closed`, `blocked` or `ci-stuck`;
- `failed`: `spec-blocked`, and any other failed exit reached after the pipeline bootstrapped `issue-<id>`.

If it exits non-zero, do not force it (no retry, stash, discard or `checkout -f`): append `"; working tree release refused (uncommitted tracked changes)"` to the summary. A refused release does not change the status. The `spec-blocked` summary must still **start** with the verbatim reason, because callers match on its prefix, so only append the note.

No other path releases here:

- the `success` exit: the pipeline already released as part of its cleanup;
- the Step 2 and Step 3 exits on a first invocation: nothing was bootstrapped yet. A Step 3 exit on a `ScheduleWakeup` re-entry comes after the bootstrap, so it releases;
- `OUTCOME=pending`, Retry and a Reimplement that goes back to Step 4: these are not exits. A Reimplement stopped by a non-zero `cleanup-branch` is a `failed` exit, so it releases.

The release leaves any open PR and the `issue-<id>` branch in place, so the user can `git checkout issue-<id>` to continue by hand.

Then end with:

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-resolve-issue --status success|declined|failed --summary "<one line>" [--issue <id>] [--pr <n>]
```

Relay its stdout to the user verbatim, as the last thing you print. Do not summarize, reformat or add to it. Pass no `--next` on any path. See [Skill Finish](../docs/agents/architecture/skill-finish.md).

The `pending` reschedule in Step 5 is not an exit and prints no report.

Do not ask for confirmation at any point except the three explicit questions above, for the `closed`, `blocked` and `ci-stuck` outcomes. The `spec-blocked` outcome never asks anything.
