# Stale Plan

This step runs only when `PLAN_EXISTS=true`, after [Resolve the spec](file_definition.md#resolve-the-spec) and before [Present an overview and ask for confirmation](write_and_confirm.md#present-an-overview-and-ask-for-confirmation). It recovers a plan the fix-step preflight would block with `spec changed since planning:` (see [Stale-plan recovery](../../docs/agents/architecture/spec-pipeline.md#stale-plan-recovery)).

The script owns staleness, the options, the menu and the actions. This step only relays its output and answers its fallbacks. Never edit a `Spec revision:` stamp or delete plan files by hand: re-stamp and re-plan happen only through the script.

The existing plan files in `PLAN_DIR` were already read by [file_definition.md](file_definition.md), before any option is chosen. A re-plan removes them, so that earlier read is the only context the new plan gets from them.

## 1. Invoke

First run (resolve the path relative to this file's directory):

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" plan-issue user.choice
```

On a non-zero exit, do not invoke the script: relay the `DIAGNOSTIC=` lines (or the error) and **fail with** `plan_recovery.sh` (see [Failed exits](write_and_confirm.md#failed-exits)).

```bash
../../arcanum/_lib/plan_recovery.sh "$REPO_PATH" <id> <PLAN_DIR>
```

> Resolve `../../arcanum/_lib/plan_recovery.sh` relative to this file's directory. `<PLAN_DIR>` is the repo-relative `PLAN_DIR` printed by `resolve_plan_paths.sh`.

Read stdout as `KEY=value` lines and branch on the exit code. Re-invocations below add exactly one action flag (`--replan` or `--restamp`) to the same arguments.

## 2. Exit `0` — not stale, or a choice was carried out

- **`STALE=false`**: the plan is not stale. Continue to [Present an overview and ask for confirmation](write_and_confirm.md#present-an-overview-and-ask-for-confirmation), as for any existing plan.
- **`CHOICE=keep`**: the plan is left unchanged. Tell the user, in one line, that it will still fail the fix-step preflight with `spec changed since planning:` until it is re-planned or re-stamped. Then continue to [Present an overview and ask for confirmation](write_and_confirm.md#present-an-overview-and-ask-for-confirmation).
- **`CHOICE=restamp`**: relay each `RESTAMPED=<path>` line and the `REVISION=` line to the user, then continue to [Present an overview and ask for confirmation](write_and_confirm.md#present-an-overview-and-ask-for-confirmation). The rewritten files are uncommitted; [Commit and publish the plan](write_and_confirm.md#commit-and-publish-the-plan) commits them.
- **`CHOICE=replan`**: relay the `REMOVED=` line. `PLAN_DIR` is now empty. Continue down the new-plan path as if `PLAN_EXISTS=false`: [identify the project folder](identify_project_folder.md), then [discuss the issue](write_and_confirm.md#discuss-the-issue-with-the-user) and write the new plan, recording and stamping the spec as for any new plan (see [Record the spec in the plan](write_and_confirm.md#record-the-spec-in-the-plan)). Use the old plan only as context. [Commit and publish the plan](write_and_confirm.md#commit-and-publish-the-plan) commits the removal of the old files together with the new plan.

## 3. Exit `3` — Chat

The user picked Chat (`CHOICE=chat`). Talk it through with the user in chat. Re-plan and re-stamp are never carried out by hand: when the user settles on one, re-invoke with `--replan` or `--restamp` and handle the result as above. When the user settles on keeping the plan, handle it as `CHOICE=keep`.

## 4. Exit `4` — no TTY (`FALLBACK=chat`)

1. Show the spec diff: run the script again with `--diff` and show its output to the user (the raw diff, or the `no baseline: the plan was never committed` line).

   ```bash
   ../../arcanum/_lib/plan_recovery.sh "$REPO_PATH" <id> <PLAN_DIR> --diff
   ```

   If this call exits non-zero, **fail with** `plan_recovery.sh` (see [Failed exits](write_and_confirm.md#failed-exits)).
2. Show the `MESSAGE=` lines from the exit-`4` output to the user.
3. Ask one `AskUserQuestion` built **only** from the `OPTION=` lines, in the order given. Map each choice id one-to-one to a label (`replan` to "Re-plan", `restamp` to "Re-stamp", `keep` to "Keep the plan", `chat` to "Chat"). Do not add, drop or reorder options: `restamp` is offered only when the script printed it.
4. Map the answer:

| Answer | Action |
| --- | --- |
| `replan` | re-invoke with `--replan` |
| `restamp` | re-invoke with `--restamp` |
| `keep` | handle as `CHOICE=keep` |
| `chat` | handle as exit `3` |

- A free-text "Other" answer counts as Chat, with the text as context.
- A dismissed `AskUserQuestion` counts as `keep`.
- If `AskUserQuestion` is unavailable (headless, tool denied), handle it as `CHOICE=keep`.

## 5. Exit `2` — rejected action flag

The current state does not allow the action (not stale, or `--restamp` with `KIND=hub`). Relay stderr to the user, then return to the menu: re-invoke with no flag, and handle the result from [1. Invoke](#1-invoke) on.

## 6. Exit `130` — dismissal

This is a dismissal, so take the declined exit, the same way as the spec dialogue's `CHOICE=abort`. Release the working tree: `../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` (resolved relative to this file's directory), then print the `declined` report (see [Closing report](write_and_confirm.md#closing-report)) and relay it verbatim. No next-step offer:

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill plan-issue --status declined --issue <id> \
  --summary "Planning for issue #<id> stopped: the stale-plan recovery was dismissed."
```

## 7. Exit `1` — error

Relay stderr to the user, then **fail with** `plan_recovery.sh` (see [Failed exits](write_and_confirm.md#failed-exits)).
