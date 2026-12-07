# Issue: Spec-aware re-dispatch for PR comments in auto-resolve-issue

## Description

Follow-up to #995, which made `auto-fix-issue`'s dispatch, review and docs spec-aware. After the PR is published, `auto-resolve-issue` re-dispatches specialists for actionable PR comments (`steps/handle_comment.md`) and for failed check-runs (`steps/process_one_issue.md`). This issue makes those re-dispatches spec-aware as well. `auto-fix-all` reuses `process_one_issue.md`, so it picks up the change too.

## Problem

Re-dispatches triggered by PR comments in `auto-resolve-issue/steps/handle_comment.md` run after the PR is published. `auto-fix-issue`'s spec preflight (Step 2b) doesn't run before them, so these re-dispatches get no spec context. The declared spec could also have changed since planning.

CI-failure dispatches in `process_one_issue.md` don't go through `handle_comment.md`'s "Dispatching" section, and `process_one_issue.md` passes only `OUTCOME=blocked` (not `spec-blocked`) up from comment handling. `docs/agents/architecture/spec-pipeline.md` still lists this gap as "follow-up #1000".

## Expected Behavior

Before the first dispatch of each batch of actionable PR comments (or each round of failed check-runs), `auto-resolve-issue` runs `arcanum/_lib/spec_preflight.sh`. It runs on every issue: one without a spec gets an empty `HUB=`, and its dispatches stay as they are today.

- On `PREFLIGHT=fail`, it reports `OUTCOME=spec-blocked` with the summary verbatim.
- On `ok` with a non-empty `HUB=`, it passes the same spec context that #995 defines for `dispatch_agents.md`, including the `spec scope divergence:` failure path. For comment dispatches, the owner's comment overrides the spec on technical detail (see [Precedence for PR-comment dispatches](#precedence-for-pr-comment-dispatches)).

### Edge cases

- **Spec edited while the PR is open:** the next actionable batch fails with `spec changed since planning: …` → `spec-blocked`. This is intentionally strict, to match `auto-fix-issue`.
- **Batch with only questions:** no preflight, so replies still go out even when the spec is broken.
- **Mixed batch with a failing preflight:** questions get answered, actionable comments get no dispatch, then `spec-blocked`.
- **CI failure on an issue without a spec:** empty `HUB`, so behaviour is unchanged.
- **Resume after `ScheduleWakeup`:** covered, because the preflight runs per batch.

## Solution

### Scope

In scope, all in `auto-resolve-issue` (and so also `auto-fix-all`, which reuses `process_one_issue.md`):

- Actionable PR-comment dispatches in `auto-resolve-issue/steps/handle_comment.md` ("Dispatching"), including the case where the architect handles a comment itself.
- Failed check-run dispatches in `auto-resolve-issue/steps/process_one_issue.md`: the `wait_ci.sh` failed branch and the `wait_ci_and_merge.sh` failed branch. Neither goes through `handle_comment.md`'s "Dispatching" section today (they only reuse "Choosing the responsible agent(s)"), so they need their own edit, or a pointer to a shared section in `handle_comment.md`.
- Passing `OUTCOME=spec-blocked` up from those paths to the top level of `process_one_issue.md`.
- Updating `docs/agents/architecture/spec-pipeline.md` (it currently says PR-comment re-dispatches do not carry the spec context yet, "follow-up #1000").

Out of scope:

- The merge-conflict dispatch in `process_one_issue.md` Step 1 (`STATUS=conflict` from `checkout_from_main.sh`): resolving a merge is not implementing plan work, so no spec context there.
- Replies to questions in PR comments ("Replying to a question"): there's no code change, so no preflight and no spec context.
- Any change to `auto-fix-issue`, to `spec_preflight.sh` or to the coordinators' handling of `OUTCOME=spec-blocked` (already in place in `auto-resolve-issue/SKILL.md` and `auto-fix-all/SKILL.md`).

### Design

#### When the preflight runs

- Once per comment batch (or CI-failure round), right before the first dispatch of that batch. Not once per comment.
- Only when the batch has at least one actionable item. A batch with only questions skips it.
- Questions in a mixed batch are answered first, before the preflight, so a spec failure never leaves them unanswered.
- It always runs, whether or not the issue declares a spec: the script decides. An issue without a spec gets `PREFLIGHT=ok` with an empty `HUB=`, and the dispatch instructions stay exactly as they are today. Don't add a separate "does the issue declare a spec?" check.
- `PLAN_DIR` comes from `auto-fix-issue/scripts/resolve_plan_paths.sh`, as in `auto-fix-issue` Step 2b.
- Since the preflight runs on every batch, a run resumed after `ScheduleWakeup` re-checks the spec on its next batch with no extra resume rule.

#### Branching on the result

- `PREFLIGHT=fail`: dispatch nothing for the batch. Report `OUTCOME=spec-blocked REASON="<SUMMARY>"` with the script's `SUMMARY` verbatim. That covers `spec not ready:` and `spec changed since planning:`, including a spec edited while the PR is open. Recovery stays the user's (`/plan-issue <id>`, whose stale-plan step re-plans or re-stamps).
- Script exits `1`: report `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"` (not a spec failure, same split as `auto-fix-issue` Step 2b).
- `PREFLIGHT=ok` with a non-empty `HUB=`: append the spec context to every dispatch instruction in the batch, and apply it to the architect's own work too, the same way `dispatch_agents.md` does for an unowned plan.

#### Spec context text

Don't copy #995's block. `handle_comment.md` points to the "Spec context" section of `auto-fix-issue/steps/dispatch_agents.md` and tells the architect to append that block with the literal `HUB`/`PART` paths substituted. That section stays the one source of truth for the hub/parts reading rule and the base precedence wording. Comment dispatches add the comment-precedence paragraph below. The CI-failure branches in `process_one_issue.md` point to the same `handle_comment.md` step instead of repeating it.

#### Precedence for PR-comment dispatches

The task here is an explicit request from the PR owner, not the plan, so #995's rule changes for comments:

- **Technical detail: the owner's comment wins over the spec.** The agent does what the comment asks, and records each difference from the spec as its own line in the `commit_change.sh` body, as `Comment over spec: <what the spec says> -> <what the comment asked, and what was done>`. Where the comment says nothing, the spec still wins over the plan, with the `Spec over plan:` line from #995 unchanged.
- **Scope: unchanged.** If a comment asks for work the spec rules out, or the spec requires work the issue/plan excludes, the agent stops without committing that work and reports `spec scope divergence: <description>`.
- **Failed check-run dispatches** have no owner request, so #995's rule applies to them unchanged.

So `handle_comment.md` appends the shared "Spec context" block from `dispatch_agents.md`, plus this one extra comment-precedence paragraph for comment dispatches only.

#### Scope divergence and passing the outcome up

- A dispatched agent (or the architect) that reports `spec scope divergence: <description>` stops the batch, the same way a blocked dispatch does. The PR-phase step reports `OUTCOME=spec-blocked REASON="<reason>"` verbatim. When several agents report one in the same batch, keep the prefix once and join the descriptions with `; `, as in `auto-fix-issue` Step 4.
- `process_one_issue.md` (the "commented" branch, line ~266, and both CI-failure branches) passes `OUTCOME=spec-blocked` up to the top level, as it already does for `OUTCOME=blocked`.
- State left behind: the PR stays open, commits already pushed from that batch stay on the branch, and the issue keeps its `working` tag. The coordinators already end with a `failed` closing report without asking anything.

### Backward compatibility

Issues without a spec behave exactly as before (empty `HUB`). The only cost is one extra `spec_preflight.sh` call (a `gh` issue fetch and a `git log`) per actionable batch. `spec-blocked` is a new possible outcome of the PR-monitoring phase, but both coordinators already handle it.

### Testing strategy

Only skill markdown changes, and no script changes, so there are no new unit specs. The checks are:

- `skill-reviewer` on the changed step files: no inline deterministic logic, and the preflight is a single script call branching on `PREFLIGHT=`.
- A doc consistency check that `spec-pipeline.md`, `handle_comment.md`, `process_one_issue.md` and both coordinators' `OUTCOME` lists agree.

### Performance, security, migration, interaction

- Performance and security: negligible. One extra read-only call per actionable batch, and no new attack surface.
- Migration: none. No config or file shape changes in consuming repos.
- Script-driven interaction: none. There are no user prompts, and the step reuses the existing `spec_preflight.sh`.
- New root-level folder: none.

## Benefits

- Changes made after the PR opens follow the same spec as the first implementation, so a review round can't quietly drift from the spec.
- A spec that changes, or isn't ready, while the PR is open is caught as `spec-blocked` instead of being implemented against stale context.
- Owner comments keep the final say on technical detail, and every override is traceable through `Comment over spec:` commit lines.
