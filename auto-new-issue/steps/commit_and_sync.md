# Commit the Issue File and Sync to GitHub

## Closing report

Every exit of this skill ends with exactly one report printed by the shared script. That covers the success in [Success report](#success-report) below, the failed exits in this file, and the exits in [run.md](run.md) (`STATUS=existing` and a failed Step 1):

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-new-issue --status success|failed \
  --summary "<one line>" [--issue <ID>] [--next "/auto-plan-issue <ID>"] [--nested]
```

> Resolve `../arcanum/_lib/finish_report.sh` relative to the `auto-new-issue` skill folder, the same folder the `scripts/...` calls in these steps resolve against. This skill never asks the user anything, so there is no `declined` status. It changes no labels, so `--label-change` is never passed.

- Relay its stdout **verbatim** as the last thing you print. Never hand-format, extend, or paraphrase it.
- Pass only what actually happened: `--issue <ID>` only once an id is known.
- `failed` reports never carry `--next`.
- If the script itself exits non-zero (usage error), say in one line that the closing report could not be rendered, and end.

### Nested runs

When your invocation carried `NESTED=true` (see [run.md](run.md)), make every `finish_report.sh` call in this file and in [run.md](run.md) with the same flags **minus `--next`**, **plus `--nested`**. The script then prints a `FINISH_*` result block instead of a report. End by relaying that block verbatim to your caller, with no report and no `Next:` line.

### Releasing the branch

On a top-level run (no `NESTED=true`), every exit reached after `checkout_from_main.sh` checked out `issue-<ID>` (see [Bootstrap the branch](run.md#bootstrap-the-branch)) releases the working tree to the safe branch right before its closing report: the success report, the `STATUS=existing` exit, and every failed exit from that point on, including an unresolved merge conflict. Run:

```bash
../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

> Resolve `../arcanum/_lib/checkout_safe_branch.sh` relative to the `auto-new-issue` skill folder.

If the release exits non-zero (e.g. uncommitted changes to tracked files), do not force it; say in the report summary that the release was refused. Skip the release on exits where nothing was checked out: no checkout was reached yet, or `checkout_from_main.sh` failed without checking out. A nested run (`NESTED=true`) never releases: its caller owns the branch.

### Failed exits

Whenever a step below (or in [run.md](run.md)) says "**fail with** `<step>`", stop the skill right there. Leave any files already written on disk, and do not retry. First apply [Releasing the branch](#releasing-the-branch), then print the `failed` report, with a summary naming the failed step:

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-new-issue --status failed [--issue <ID>] \
  --summary "<step> failed: <short reason>."
```

Pass `--issue <ID>` only when an id was known when the step failed. Then end, with no `--next`.

## Mint the GitHub issue if needed

If Step 1's `STATUS` was `missing_id`, no real GitHub issue exists yet. Mint one now, **before committing**:

```bash
scripts/github.sh create "$REPO_PATH" "<Title>" <temp_file>
```

If it exits non-zero, **fail with** `github.sh create`. No id exists yet, so omit `--issue` from the report.

On success, parse the returned `ID` and `FILE` — these replace the placeholder values from Step 1 and are used for the rest of this step. The script already wrote the body to the canonical `FILE`, so skip "Sync to GitHub" below entirely once this runs.

Otherwise (the ID was already known from Step 1, e.g. an explicit numeric id or a successful fetch), skip this sub-step and the next one, and proceed directly to "Commit" with the `ID`/`FILE` already known.

## Check out the minted issue's branch

Only when "Mint the GitHub issue if needed" just ran: the branch can only be named now. **Before committing**, [bootstrap the branch](run.md#bootstrap-the-branch) with the newly minted `ID`, including its `STATUS=conflict` handling. The new `FILE` is untracked, so it survives the checkout.

If this fails (either **fail with** case there, with `--issue <ID>`), say in the report summary that nothing is lost: GitHub issue #`<ID>` already holds the canonical body, and the local `FILE` stays on disk.

## Commit

Run:

```bash
scripts/commit_issue.sh "$REPO_PATH" <FILE> <ID> "<your AI model name>" "<your AI model noreply email>"
```

If it exits non-zero, **fail with** `commit_issue.sh` (with `--issue <ID>`).

This stages `<FILE>` and commits it using the repo's commit message template (`.github/commit_message_template.md`), with `type=docs`, `scope=issue`, subject `"add issue file"`, and the agent fixed to `architect`. Never commit by hand — always go through this script.

## Sync to GitHub

Skip this step if "Mint the GitHub issue if needed" above already ran — the body is already canonical on GitHub.

Otherwise, run:

```bash
../arcanum/_lib/issue_body_push.sh "$REPO_PATH" <ID> <FILE> --title "<Title>"
```

> Resolve `../arcanum/_lib/issue_body_push.sh` relative to the `auto-new-issue` skill folder.

`$REPO_PATH` is the target project's root, threaded through from Step 1 of [run.md](run.md) — the script requires it explicitly rather than resolving the GitHub domain/repository from ambient `git remote get-url origin`. The body is read directly from the saved issue file. The script also guards the issue's `**Spec hub:**` pointer: it re-inserts a dropped pointer and refuses a changed one.

If it exits non-zero (a refused pointer change, a failed fetch of the current body, or a failed push), **fail with** `issue_body_push.sh` (with `--issue <ID>`). Log any `WARNING=` lines it printed.

## Success report

Once the sync command returns, or is skipped because the issue was just minted, the issue creation is complete. On a top-level run, first apply [Releasing the branch](#releasing-the-branch). Then print the `success` report and relay it verbatim (see [Closing report](#closing-report)):

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-new-issue --status success --issue <ID> \
  --summary "Issue #<ID> created, committed and synced to GitHub." --next "/auto-plan-issue <ID>"
```

With `NESTED=true`, drop `--next` and add `--nested` (see [Nested runs](#nested-runs)).
