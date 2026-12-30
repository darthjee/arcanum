# Autonomously Produce an Implementation Plan

You are the **architect**. Your job is to autonomously produce a complete implementation plan for an issue — no questions to the user, no confirmation loop. Follow the steps below precisely and in order.

The issues folder is always `docs/agents/issues` and the plans folder is always `docs/agents/plans`. `REPO_PATH` (the target project's root) is carried in from your invocation prompt or from whichever nested caller read this file directly — thread it through to Step 5's `commit_plan.sh` call.

The invocation prompt may also carry `NESTED=true`, set by a nested caller such as `auto-fix-all` or `discuss-issue`. Its absence means this is a top-level run. When present, pass `NESTED=true` on to any run this skill nests in turn (currently none). It changes how every exit ends: see [Closing report](#closing-report) below, which defines the report for every exit path.

The invocation prompt may also carry `SPEC_PROCEED=true`, passed alongside `NESTED=true` only by `discuss-issue`. It means the user chose "proceed without the spec" in this session, and it is never persisted. It only matters in [Resolve the spec](#resolve-the-spec) below.

It may also carry `RESTORED_PATHS`, a list of repo-relative spec file paths (each under `docs/agents/specs/`) that a nested `discuss-issue` restored and left uncommitted. It is optional, and used only by Step 5.

## Step 1 — Resolve the issue ID, bootstrap the branch, and resolve plan paths

Parse the issue ID from the skill argument (accept `99` or `#99` — strip the `#`). If no numeric id can be parsed, there is nothing to check out: **fail with** `resolve_plan_paths.sh`, without `--issue` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

### Bootstrap the branch

The issue file usually exists only on `issue-<id>` (where `discuss-issue` committed it), and the plan is committed there, so check that branch out **before** looking for any file. Run:

```bash
../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id>
```

> Resolve `../auto-fix-all/scripts/checkout_from_main.sh` relative to the `auto-plan-issue` skill folder. This is the same bootstrap script `auto-fix-all` uses. It fetches `origin`, reuses branch `issue-<id>` merged up to date with `origin/main` if it already exists locally or remotely, or creates it fresh from `origin/main` otherwise.

Run it on every run, nested or not, with no attempt to detect whether the run is standalone. It is idempotent (when a nested caller has just run it, the merge is a no-op), it mirrors `auto-fix-issue` Step 1, and it covers the `discuss-issue` clearing handoff, which runs a top-level `/auto-plan-issue` while already on `issue-<id>`.

It prints `BRANCH=<branch>`, then either `STATUS=ok` or `STATUS=conflict` followed by the conflicted paths (a conflict also exits `2`).

- **`STATUS=ok`**: continue below.
- **`STATUS=conflict`**: apply the same responsible-agent-selection approach as [`auto-resolve-issue/steps/handle_comment.md`](../../auto-resolve-issue/steps/handle_comment.md)'s "Choosing the responsible agent(s)" section, treating each conflicted path it printed like a failed check-run name — dispatch the responsible specialist(s) (or resolve it yourself, as architect, if none seem responsible) to fix the conflict, then run `git -C "$REPO_PATH" add` on the resolved paths and `git -C "$REPO_PATH" commit` with no message argument (the merge-commit message `git merge --no-edit` already prepared is reused as-is) — never bare `git add`/`git commit`, which would operate against the Bash tool's ambient cwd instead of the target repo. No user interaction. If the conflict cannot be resolved, **fail with** `checkout_from_main.sh (merge conflict)`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).
- **Any other non-zero exit** (no `STATUS=conflict`; e.g. a dirty working tree blocking the checkout): **fail with** `checkout_from_main.sh`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

### Resolve the plan paths

Run:

```bash
scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>
```

> Resolve `scripts/resolve_plan_paths.sh` relative to the `auto-plan-issue` skill folder.

If the script exits non-zero (e.g. no issue file found for `<id>`), **fail with** `resolve_plan_paths.sh`, with `--issue <id>` (see [Failed exits](#failed-exits)) — there is nothing to plan. With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

Otherwise, parse the key=value output to obtain `ISSUE_FILE`, `PLAN_DIR`, `PLAN_FILE`, and `PLAN_EXISTS`.

- Read `ISSUE_FILE` to understand the issue.
- If `PLAN_EXISTS=true`, a plan already exists for this issue. Read the existing file(s) in `PLAN_DIR`. This skill never overwrites an existing plan, so write and commit nothing. On a top-level run, first run [Auto-next](#auto-next). Then end with the `success` report (see [Closing report](#closing-report)):

  ```bash
  ../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-plan-issue --status success --issue <id> \
    --summary "Plan for #<id> already exists; nothing was written." --next "/loop /auto-resolve-issue <id>"
  ```

  > With `NESTED=true`, skip [Auto-next](#auto-next), drop `--next` and add `--nested`, then relay the `FINISH_*` block to your caller (see [Nested runs](#nested-runs)).

### Resolve the spec

Reached only when `PLAN_EXISTS=false` (the "plan already exists" exit above plans nothing and does not resolve a spec). Run:

```bash
../arcanum/_lib/spec_resolve.sh "$REPO_PATH" <id>
```

> Resolve `../arcanum/_lib/spec_resolve.sh` relative to the `auto-plan-issue` skill folder. It prints `KEY=value` lines and exits `0` for every state, `1` on error. Never call `spec_dialogue.sh` here: its no-TTY fallback asks the user, and this skill never asks anything. A restored spec file therefore never occurs in this skill.

- **Exit `1`**: **fail with** `resolve spec` and the error, with `--issue <id>` (see [Failed exits](#failed-exits)). The summary carries **neither** `spec not ready:` nor `spec scope divergence:`. With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).
- **`STATE=none`**: continue silently, exactly as before.
- **`STATE=ready`**: read the `HUB=` file, then every `PART=` file in the order given, before Step 2's exploration. Keep the hub path and the sections you rely on for the plan (see [write_plan.md](write_plan.md)). Keep every `WARNING=` line for the plan's `## Notes`.
- **`STATE=not_ready`**:
  - With `SPEC_PROCEED=true` in the invocation: continue without the spec, and keep this line for the plan's `## Notes`: "planned without the declared spec at `<path>` by user choice in discuss-issue".
  - Otherwise **fail with** `resolve spec`, with `--issue <id>` (see [Failed exits](#failed-exits)) and the summary `spec not ready: <REASON> at <path>; <MESSAGE>`. Take `<path>` from the link in `SOURCE_LINE=`, `<REASON>` from `REASON=`, and `<MESSAGE>` from `MESSAGE=` (it already says "generation has not run yet" or names the deleting commit). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

For both spec failures (`spec not ready:` and `spec scope divergence:`), pass the quoted summary to `finish_report.sh --summary` **exactly as written**, as the whole summary: do not wrap it in the usual `<step> failed: <short reason>.` form, because `auto-resolve-issue` recognises these failures by the prefix the summary starts with.

### The spec wins on detail

When a spec was read, it is the source of technical detail for Steps 2 to 4. Where the spec and the issue differ on **detail**, follow the spec silently: never fail and never ask. Only a **scope** divergence fails the run: the spec requires work the issue excludes, or the issue asks for something the spec rules out. Then **fail with** `resolve spec`, with `--issue <id>` (see [Failed exits](#failed-exits)) and the summary `spec scope divergence: <one line describing the divergence>`. With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

## Step 2 — Identify the project folder and explore the codebase

Read [explore_codebase.md](explore_codebase.md) and follow the instructions there. Unlike the interactive `plan-issue` skill, you explore the codebase freely and without asking permission. If [Resolve the spec](#resolve-the-spec) read a spec, exploration starts from it, and a scope divergence found along the way fails the run as described in [The spec wins on detail](#the-spec-wins-on-detail).

If exploring the codebase cannot complete, **fail with** `explore codebase`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

## Step 3 — Determine agent split

Read [determine_agents.md](determine_agents.md) and follow the instructions there to decide whether the plan is split across specialist agents.

If determining the agent split cannot complete, **fail with** `determine agents`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

## Step 4 — Write the plan file(s)

Read [write_plan.md](write_plan.md) and follow the instructions there to write `plan.md` and, if applicable, one file per involved agent inside `PLAN_DIR`. Where a spec was read, the plan follows it on technical detail (see [The spec wins on detail](#the-spec-wins-on-detail)).

If writing the plan cannot complete, **fail with** `write plan`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

## Step 5 — Commit the plan

Run:

```bash
scripts/commit_plan.sh "$REPO_PATH" <PLAN_DIR> <id> "<your AI model name>" "<your AI model noreply email>" [--extra-path <path>]...
```

> Resolve `scripts/commit_plan.sh` relative to the `auto-plan-issue` skill folder.

Before staging or pushing, the commit command validates every `Spec:` line in every top-level `*.md` file of `PLAN_DIR` (`plan.md` first, then the rest sorted). Each must be `Spec: [<title>](<hub path>)` with a canonical repo-relative hub path; the first offending line fails the command, naming its file, before any git add/commit/push. Do not retry or repair the line by hand; surface the script's actionable error and fail with `commit_plan.sh`.

Add one `--extra-path <path>` per entry of `RESTORED_PATHS` when the invocation carried it, so the restored spec files go into the same commit; without `RESTORED_PATHS`, call it exactly as before. This stages every file under `PLAN_DIR` (and each extra path) and commits them using the repo's commit message template, with `type=docs`, `scope=plan`, subject `"add implementation plan"`, and the agent fixed to `architect`. Never commit by hand — always go through this script.

If it exits non-zero, **fail with** `commit_plan.sh`, with `--issue <id>` (see [Failed exits](#failed-exits)). With `NESTED=true`, add `--nested` (see [Nested runs](#nested-runs)).

## Step 6 — Done

Do not ask for confirmation and do not invoke any fix/PR skill — that orchestration belongs to a separate skill. The one exception is the opt-in chain in [Auto-next](#auto-next), which only hands `/loop /auto-resolve-issue <id>` on when `next_step.auto.auto-plan-issue` is `true`.

On a top-level run, first run [Auto-next](#auto-next). Then print the `success` report and relay it verbatim (see [Closing report](#closing-report)):

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-plan-issue --status success --issue <id> \
  --summary "Plan for #<id> written and committed in <PLAN_DIR>." --next "/loop /auto-resolve-issue <id>"
```

With `NESTED=true`, skip [Auto-next](#auto-next), drop `--next` and add `--nested` (see [Nested runs](#nested-runs)).

## Auto-next

Used by both success exits (Step 1's "plan already exists" path and Step 6), **only on a top-level run**. A nested run (`NESTED=true`) never calls `auto_next.sh` and never chains: it returns its `FINISH_*` block as usual.

Before printing the success report, run:

```bash
scripts/auto_next.sh "$REPO_PATH" <id>
```

> Resolve `scripts/auto_next.sh` relative to the `auto-plan-issue` skill folder. When HEAD is `issue-<id>` it always pushes the plan commit and marks the issue `Ready` (`refined` removed, `ready` added), whether or not it chains. It then either chains or releases the working tree to the safe branch. It prints, as `key=value` lines on stdout, and exits `0`:
>
> - `CHAIN=yes`, then `CLEAR=true` when `next_step.clear.auto-plan-issue` is also `true`, then `READY=<true|false>`. The run stays on `issue-<id>`.
> - `CHAIN=no`, `REASON=config`, `READY=<true|false>`, `RELEASED=<true|false>`. `next_step.auto.auto-plan-issue` is not `true`, so the run was released to the safe branch.
> - `CHAIN=no`, `REASON=push`. The push failed, so nothing else ran and the run stays on `issue-<id>`.
> - `CHAIN=no`, `REASON=branch`. HEAD is not `issue-<id>`, so nothing ran.
>
> On a usage error or a failed config read it prints nothing on stdout, an error on stderr, and exits `1`. When it chains, its stderr carries the `auto-continuing: ...` notice.

Then print the success report as usual (`--next "/loop /auto-resolve-issue <id>"`), adding `--label-change refined:ready` whenever the output has `READY=true` (see [Closing report](#closing-report)), and:

- **`CHAIN=yes`**: print the `auto-continuing: ...` notice line from its stderr, then the report, then one last line, exactly `AUTO_NEXT=/loop /auto-resolve-issue <id>`. The coordinator in [SKILL.md](../SKILL.md) reads that line and runs the chain (see there). Do not invoke `/loop` or `auto-resolve-issue` yourself.
- **`CHAIN=yes` followed by `CLEAR=true`**: same as `CHAIN=yes`, but end with two lines, in this order: `AUTO_CLEAR=true`, then `AUTO_NEXT=/loop /auto-resolve-issue <id>`. `AUTO_NEXT=` is always the last line; without `CLEAR=true` there is no `AUTO_CLEAR` line. The coordinator hands the command off per [Clearing](../../docs/agents/architecture/skill-finish.md#clearing).
- **`CHAIN=no` with `REASON=config`**: end after the report. If `RELEASED=false`, first add one line after the report saying the release to the safe branch was refused, quoting the reason from its stderr.
- **`CHAIN=no` with `REASON=push`**: after the report, add one line saying the plan push failed, whether or not it would have chained, so the run stays on `issue-<id>`, quoting the git error from its stderr. Then end.
- **`CHAIN=no` with `REASON=branch`**: end after the report, as without Auto-next.
- **exit `1`**: after the report, add one line saying the auto-next check failed, quoting its stderr. Then end.

## Closing report

Every exit of this skill ends with exactly one report printed by the shared script:

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-plan-issue --status success|failed \
  --summary "<one line>" [--issue <id>] [--next "/loop /auto-resolve-issue <id>"] [--nested]
```

> Resolve `../arcanum/_lib/finish_report.sh` relative to the `auto-plan-issue` skill folder, the same folder the `scripts/...` calls in these steps resolve against. This skill never asks the user anything, so there is no `declined` status. On a top-level run, pass `--label-change refined:ready` only when [Auto-next](#auto-next) printed `READY=true`; every other report, and every nested run, never passes `--label-change`.

- Relay its stdout **verbatim** as the last thing you print (only the [Auto-next](#auto-next) line or note may follow it). Never hand-format, extend, or paraphrase it.
- Pass only what actually happened: `--issue <id>` only once an id is known.
- `failed` reports never carry `--next`.
- If the script itself exits non-zero (usage error), say in one line that the closing report could not be rendered, and end.

### Nested runs

When your invocation carried `NESTED=true`, make every `finish_report.sh` call in this file with the same flags **minus `--next`**, **plus `--nested`**. The script then prints a `FINISH_*` result block instead of a report. End by relaying that block verbatim to your caller, with no report and no `Next:` line.

### Failed exits

Whenever a step above says "**fail with** `<step>`", stop the skill right there. Leave any files already written on disk, and do not retry.

On a top-level run, if `checkout_from_main.sh` already checked out `issue-<id>` (that is, the failure is an unresolved merge conflict or happens anywhere after the bootstrap in Step 1), release the working tree to the safe branch first:

```bash
../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

> Resolve `../arcanum/_lib/checkout_safe_branch.sh` relative to the `auto-plan-issue` skill folder.

If the release itself exits non-zero (e.g. uncommitted changes to tracked files), do not force it; say in the report summary that the release was refused. Skip the release when no numeric id was parsed or `checkout_from_main.sh` failed without checking out. A nested run (`NESTED=true`) never releases: its caller owns the branch. The success exits need no release here, since [Auto-next](#auto-next) handles it.

Then print the `failed` report, with a summary naming the failed step:

```bash
../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-plan-issue --status failed [--issue <id>] \
  --summary "<step> failed: <short reason>."
```

Pass `--issue <id>` only when the id was parsed when the step failed. Then end, with no `--next`.
