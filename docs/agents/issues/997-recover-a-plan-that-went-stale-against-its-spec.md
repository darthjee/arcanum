# Issue: Recover a plan that went stale against its spec

## Description

Spun off from #994 (spec preflight in `auto-fix-issue`). Give the user a supported way to bring a plan that went stale against its spec back in line with the current spec, so a spec-blocked issue can move through the pipeline again.

## Problem

Once the fix step fails with `spec changed since planning: <path>`, every rerun fails the same way. The plan already exists, so `auto-plan-issue` exits "plan already exists" without re-planning. `plan-issue` on an existing plan (`PLAN_EXISTS=true`) only re-presents it and never re-stamps the `Spec revision:` line. Today the only way out is to delete `docs/agents/plans/<id>-<slug>/` by hand and plan again, which is also what the preflight's hint tells the user to do.

## Expected Behavior

- Running `/plan-issue <id>` on an issue whose plan is stale detects it with the same verdict as the fix-step preflight, shows what changed in the spec, and offers to re-plan from scratch, re-stamp (accept the new revision as is, only when the hub is the same), keep the plan unchanged, or chat.
- After a re-plan or a re-stamp, the plan is committed and pushed on `issue-<id>`, and the next `auto-fix-issue` run passes the preflight.
- The preflight's blocked message points to `/plan-issue <id>` instead of telling the user to delete the plan directory by hand.
- `auto-plan-issue` and the orchestrators keep their current behavior: no automatic re-planning.

## Solution

Recovery lives in `plan-issue`, interactive only. `auto-plan-issue` is unchanged (#939 decided against automatic re-planning), and the orchestrators keep treating `spec changed since planning:` as `spec-blocked` without asking anything.

### Where it hooks in

`plan-issue` already runs "Resolve the spec" on the `PLAN_EXISTS=true` path, then goes straight to "Present an overview". A new "Stale plan" step slots in between, only when `PLAN_EXISTS=true`. Extending `plan-issue` (rather than a new `/replan-issue` skill) reuses its spec dialogue, overview/confirm loop, and commit/publish flow.

### Reaching the stale plan

Issue and plan files live only on `issue-<id>`, never on `main`. A failed `auto-fix-issue` leaves `issue-<id>` checked out, but any other run in between (`discuss-issue`, `enhance-issue`, `auto-fix-all` moving to the next issue, another machine) parks the working tree on the safe branch or never had the branch. From there `plan-issue` cannot see the stale plan: `resolve_plan_paths.sh` finds no plan (or no issue file at all). **Decision:** before resolving plan paths (step 1 of `plan-issue`), when the branch `issue-<id>` exists locally or on `origin`, run `auto-fix-all/scripts/checkout_from_main.sh` (with its usual `STATUS=conflict` handling) so the issue file and the existing plan are in the working tree. When the branch does not exist, behavior is unchanged: the bootstrap still happens at commit time. The later bootstrap in "Commit and publish the plan" stays and is idempotent. Declined and failed exits already release to the safe branch. Checking whether the branch exists is deterministic and belongs in a script (`scripter`), not inline in the step.

### What counts as stale

Exactly what the fix-step preflight calls stale, so the two can never disagree: the step runs `arcanum/_lib/spec_preflight.sh` and treats `PREFLIGHT=fail` with a `spec changed since planning:` summary as stale. Rows 3, 4, 5, 6c and 6d of the verdict table. `PREFLIGHT=ok` (including an unstamped plan, 6b) shows no offer and behaves as today. `spec not ready:` is already handled by the spec dialogue that runs just before.

### Options

One menu, offered only when the plan is stale:

- **Re-plan from scratch**: always offered.
- **Re-stamp (accept the new revision as is)**: offered only for a same-hub revision change (row 6c). Hub mismatch (5), a plan with no `Spec:` line (4) or a pointer removed from the issue (3) mean the plan was derived from a different spec or none, so accepting it as is would need to add, move or remove lines and is not a defensible "accept". Those get re-plan only.
- **Keep the plan unchanged**: continue to the overview exactly as today (it will still fail the fix-step preflight).
- **Chat**.

### Spec diff review

The plan stores only a hash, so there is no old copy. The baseline is the last commit that touched the plan directory (`git log -1 -- <plan_dir>`); the dialogue shows `git diff <baseline> -- <hub and part files>`, which also covers uncommitted spec edits. When the plan was never committed there is no baseline: say so and show the current spec file list instead, and the user decides without a diff.

### Mechanics

- **Re-stamp**: a new native command rewrites the `Spec revision:` line(s) in `<plan_dir>/*.md` with the value `spec_drift.sh --stamp` prints for the current hub, leaving everything else alone. It prints `RESTAMPED=<path>` per file. The plan files then show up modified, and the existing commit/publish step (`commit_plan.sh`) commits and pushes them.
- **Re-plan**: the skill reads the old plan for context, then the script removes `<plan_dir>`, and the skill continues down the normal new-plan path (as if `PLAN_EXISTS=false`), including the stamp. The removal is committed by `commit_plan.sh` (it stages the directory, deletions included) together with the new plan; the old plan stays in git history. Branch handling is unchanged: `checkout_from_main.sh` reuses `issue-<id>`.
- **Script shape**: one native-only, host-only command (like `spec-dialogue`: needs the real `/dev/tty`), with a shim in `arcanum/_lib/`, taking `<repo_path> <issue_id> <plan_dir>` and the action flags `--restamp` / `--replan`. It prints the menu on a TTY and, with no TTY, exits `4` with `FALLBACK=chat`, `MESSAGE=` and `OPTION=` lines, and the skill asks the same options via `AskUserQuestion` (see [Per-Repo Migrations](../architecture/per-repo-migrations.md#script-driven-interaction)). Skill-side steps are documented next to the spec dialogue step.

### Other decisions

- **Preflight hint**: the `<hint>` after `spec changed since planning: <hub>` changes from `; delete <plan_dir>/ and re-plan` to `; run /plan-issue <id> to re-plan or re-stamp`, so the blocked message names the supported recovery. Only the text after the prefix changes (the contract allows it): update `SpecPreflight.js`, its specs (`SpecPreflight_spec.js`, `specPreflightEngineDispatch_spec.js`) and the hint definition in `docs/agents/architecture/spec-pipeline.md`. The preflight's verdicts are untouched.
- **Backward compatibility**: the `spec changed since planning:` prefix is the orchestrators' contract and does not change. Unstamped legacy plans are not stale (6b), still no migration.
- **Edge cases**: a plan already committed or pushed is handled by the existing commit/publish step (modified or deleted files get committed). An open PR gets no special handling: the user is in control of the prompt, and the preflight itself is skipped once a PR is published.
- **Labels**: unchanged. `mark-ready` stays best-effort and runs after the plan is pushed, as today.
- **Migration**: none needed (no config or file shape change in consuming repos).
- **Root-level folder**: none added.
- **Agents**: `node` (the new `core/` command, its spec and the native migration-status entry), `scripter` (the `arcanum/_lib/` shim), `skill-writer` (the `plan-issue` step and the doc), `architect` for `docs/agents/architecture/spec-pipeline.md`.
- **Tests**: `core/spec` for the command (stale rows to menu options, restamp rewrites only the stamp line, replan removes the directory, no-TTY fallback, no-baseline case) and the dispatch/shim spec the existing shims have; the skill step is covered by `skill-reviewer`.

### Out of scope

- The preflight itself (#994): its verdict rows and prefixes stay as they are; only the hint wording changes (see above).

## Benefits

- A spec-blocked issue has a supported way back into the pipeline, with no manual file deletion.
- The spec change is reviewed before the plan is accepted or rewritten.
- Stale detection in `plan-issue` and in the fix-step preflight share one verdict, so they cannot disagree.
