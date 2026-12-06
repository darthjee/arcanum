# Plan File Definition

The argument `<id>` may be in the form `99` or `#99` — strip the leading `#` if present before passing it to any script below.

## Check out an existing issue branch

Before resolving any path, check out `issue-<id>` when it already exists, so the issue file and any existing plan committed there are in the working tree:

```bash
../../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id> --if-exists
```

> Resolve `../../auto-fix-all/scripts/checkout_from_main.sh` relative to this file's directory. It is the same bootstrap script used in [Commit and publish the plan](write_and_confirm.md#commit-and-publish-the-plan).

Parse `STATUS` from its output:

- **`STATUS=absent`**: neither a local nor a remote `issue-<id>` exists. Nothing was checked out; continue unchanged. The branch is created when the plan is committed.
- **`STATUS=ok`**: `issue-<id>` is checked out and merged up to date with `origin/main`. The issue file and any existing plan are now in the working tree. Continue.
- **`STATUS=conflict`**: resolve it exactly as [Commit and publish the plan](write_and_confirm.md#commit-and-publish-the-plan) step 1 describes for `STATUS=conflict`, then continue.
- **Non-zero exit**: **fail with** `checkout_from_main.sh` (see [Failed exits](write_and_confirm.md#failed-exits)). The failed exit already releases the working tree to the safe branch.

## Resolve the plan paths

Run:

```bash
../auto-plan-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>
```

> Resolve `../auto-plan-issue/scripts/resolve_plan_paths.sh` relative to the `plan-issue` skill folder (i.e., `<plan-issue>/scripts/../../../auto-plan-issue/scripts/resolve_plan_paths.sh`).

The ID must be numeric and tied to a real GitHub issue; the script enforces this and will error otherwise.

Parse the key=value output to obtain `ISSUE_FILE`, `PLAN_DIR`, `PLAN_FILE`, and `PLAN_EXISTS`.

- If the script fails (e.g. no issue file found for `<id>`), take the failed exit and end — no next-step offer:
  1. Release the working tree, since [Check out an existing issue branch](#check-out-an-existing-issue-branch) may have checked out `issue-<id>` (a harmless no-op when it printed `STATUS=absent`): `../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"`.
  2. Print the `failed` report (see [Closing report](write_and_confirm.md#closing-report)) and relay it verbatim, passing `--issue <id>` only when `<id>` was numeric:

     ```bash
     ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill plan-issue --status failed [--issue <id>] \
       --summary "resolve_plan_paths.sh failed for issue #<id>: <short reason>."
     ```

     > Resolve both `../../arcanum/_lib/` scripts relative to this file's directory.
- Read `ISSUE_FILE` to understand the issue.
- Run [Resolve the spec](#resolve-the-spec) below, on both the new-plan and the `PLAN_EXISTS=true` paths, before anything else.
- If `PLAN_EXISTS=true`, read the existing plan file(s) in `PLAN_DIR`. Then, after [Resolve the spec](#resolve-the-spec), read [stale_plan.md](stale_plan.md) and follow it. Unless it re-plans (which continues down the new-plan path), it then skips directly to the "Present an overview" section in [write_and_confirm.md](write_and_confirm.md).

## Resolve the spec

Right after reading `ISSUE_FILE`, and before [identify_project_folder.md](identify_project_folder.md) or any question to the user, read [`../../discuss-issue/steps/spec_dialogue.md`](../../discuss-issue/steps/spec_dialogue.md) and follow it with `--context plan`. That step owns the options and the menu; this skill only acts on what it hands back:

- **`ready`** (directly, or after `restore`, `fix`, `repoint` or `add_pointer`): read the `HUB=` file, then each `PART=` file in order, before identifying folders or asking anything. Relay any `WARNING=` lines to the user. Keep the hub path and the sections the plan relies on (see [Record the spec in the plan](write_and_confirm.md#record-the-spec-in-the-plan)).
- **`none`**: continue unchanged.
- **`CHOICE=proceed`**: continue without the spec. Write nothing anywhere.
- **`CHOICE=abort`** (including a dismissal, exit `130`): take the declined exit. Release the working tree: `../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"`, then print the `declined` report (see [Closing report](write_and_confirm.md#closing-report)), naming the spec path in the summary, and relay it verbatim. No next-step offer:

  ```bash
  ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill plan-issue --status declined --issue <id> \
    --summary "Planning for issue #<id> stopped: the declared spec at <path> is not ready."
  ```

- **`CHOICE=write`**: take the declined exit the same way, but the summary gives the exact `PATH=` the dialogue handed back and tells the user to write and commit the spec there and re-run `/plan-issue <id>`. This skill never writes the spec.
- **Exit `1`**: **fail with** `spec dialogue` (see [Failed exits](write_and_confirm.md#failed-exits)).

**Restored files.** Remember every `RESTORED=<path>` line the dialogue printed: they are written but uncommitted, and [Commit and publish the plan](write_and_confirm.md#commit-and-publish-the-plan) commits them with the plan.
