# Issue: Spec-aware dispatch, review and docs in auto-fix-issue

## Description

Part of #939 (spec consumption in `auto-fix-issue`). Once the preflight guarantees that a declared spec is ready and matches the plan, the specialists that `auto-fix-issue` dispatches should read the spec directly instead of relying only on what the plan carried over.

Make dispatch and review spec-aware, and document the behaviour.

**Dependencies:** Depends on the `auto-fix-issue` spec preflight sub-issue of #939.

## Problem

Once `spec-preflight` passes, `auto-fix-issue` still dispatches specialists using only the plan. They never see the spec the issue declares, so technical detail in the spec that the plan didn't carry over is lost. A scope conflict between spec and plan isn't detected either. The preflight also says nothing about which hub or parts were validated, and `spec-pipeline.md` still says `auto-plan-issue` is the only automated skill that calls the resolver.

## Expected Behavior

- When the issue declares a ready spec, every implementer in `auto-fix-issue` (specialist, or the architect on an unowned plan) receives the hub and part paths validated by the preflight, together with the precedence rule. This covers the first dispatch, the Step 5 review and every re-dispatch.
- Technical detail follows the spec, and each deviation from the plan is recorded in the commit body.
- A scope divergence fails the run with `spec scope divergence: <description>` passed as written, which the orchestrators already treat as `spec-blocked`.
- Issues without a spec behave exactly as before.

## Solution

### Scope

- `auto-fix-issue/steps/dispatch_agents.md`: when a spec is ready, the inline-plan and split-plan instructions include the repo-relative hub path and the precedence rule. The specialist reads the hub and the parts its plan touches. The spec wins on technical detail: follow it over the plan and note the difference in the commit. The issue and plan win on scope: if the plan requires work the spec rules out, or the spec requires work the plan excludes, report blocked with a `spec scope divergence: <description>` reason.
- The same applies when `auto-fix-issue` implements an unowned plan itself.
- `auto-fix-issue/steps/review_and_redispatch.md`: the Step 5 review also checks the changes against the spec, and re-dispatch instructions carry the same spec context.
- A scope divergence reported by a specialist fails the run with the summary `spec scope divergence: <description>`, passed as written.
- `docs/agents/architecture/spec-pipeline.md` documents how `auto-fix-issue` consumes the spec: preflight, drift, dispatch context and precedence. Remove any statement that `auto-fix-issue` does not call the resolver (see Docs below).

### Where dispatch gets the spec paths

`spec-preflight` gains output lines on `PREFLIGHT=ok`:

- `HUB=<repo-relative hub path>`: empty when the issue has no pointer (rule 2), set for rules 6a/6b.
- One `PART=<repo-relative part path>` line per part, in the resolver's `parts[]` order. There are none for a single-file hub.

On `PREFLIGHT=fail` neither is printed. `PREFLIGHT=` and `SUMMARY=` stay the first two lines, so callers that branch on them are unaffected.

Why: the preflight already ran the resolver, so these paths have been validated. The skill does not re-derive them from the plan's `Spec:` line or the hub's `## Parts` in markdown, which would be deterministic logic outside a script. It also keeps the security rule that every file a consumer reads comes from resolver output, never from issue-body or hub text. Step 2b already re-runs on every resume, so `HUB`/`PART` are always fresh when Steps 4 and 5 need them.

Considered and rejected: reading the plan's `Spec:` line in the skill (duplicates `SpecDrift`'s lookup order in markdown), and calling the resolver again at dispatch (a second source of truth that could disagree with the preflight).

### Spec context in the instructions

When `HUB` is non-empty, the inline-plan and split-plan instructions, and the architect's own run on an unowned plan, add:

- the hub path and every `PART` path, repo-relative;
- read the hub in full, then the parts that the plan's files or steps touch, judged from the hub's description of each part. When in doubt, read the part;
- the precedence rule: the spec wins on technical detail, while the issue and plan win on scope.

When `HUB` is empty, the instructions are unchanged.

Plans do not list parts per agent. That would change planning, which is out of scope.

### Technical-detail differences: commit note

When a specialist follows the spec over the plan, it records each difference in the `<optional body>` of `commit_change.sh`, one line each, as `Spec over plan: <what the plan said> -> <what the spec says, and what was done>`. Nothing is added to the PR body.

### Scope divergence: how it propagates

- A specialist (or the architect on an unowned plan) that hits a scope divergence stops without committing the divergent work. It reports blocked with a single-line reason, `spec scope divergence: <description>`.
- `run.md` Step 4: if a blocked report's reason starts with `spec scope divergence:`, fail with `--summary` set to that reason **verbatim**, in place of the usual `dispatch agents failed: …` form. This is the same exception as the Step 2b `PREFLIGHT=fail` summary, and `run.md`'s [Failed exits] section is updated to list both exceptions.
- If several specialists report divergences in the same dispatch round, keep the prefix once and join their descriptions with `; `, in `list_plan_agents.sh` order.
- Step 5 review: if the reviewing architect finds a scope divergence itself, or a re-dispatched agent reports one, the run fails the same way.
- Commits that other specialists already pushed stay on the branch. Recovery is the user's: re-plan or fix the spec. The orchestrators already map the prefix to `spec-blocked` (`auto-resolve-issue/steps/process_one_issue.md`, `auto-fix-all/SKILL.md`), so no change is needed there.

### Step 5 review and re-dispatch

When `HUB` is non-empty, the review also reads the hub and the relevant parts, and checks the changes against them as well as against the plan. Technical detail follows the spec, and every deviation from the plan must carry a `Spec over plan:` commit line. Re-dispatch instructions carry the same spec context and precedence rule as the first dispatch.

### Docs

- `spec-pipeline.md` § Fix-step preflight: document the `HUB=`/`PART=` lines, replacing "prints exactly two lines".
- `spec-pipeline.md` § Spec dialogue → Automation: "`auto-plan-issue` is the only automated skill that calls the resolver" becomes: `auto-plan-issue` calls it directly, and `auto-fix-issue` calls it through `spec-preflight`. Add a note that automation never asks: a scope divergence fails with `spec scope divergence:`.
- `spec-pipeline.md` consumer table: add `auto-fix-issue`, which reads the pointer through `spec-preflight`.
- Add an "`auto-fix-issue` consumption" subsection covering preflight, drift, dispatch context, precedence, the commit note and the divergence failure.
- `auto-plan-issue/steps/write_plan.md` has no statement that `auto-fix-issue` does not call the resolver (checked), so that file needs no change. The issue's original pointer to it was stale.

### Scope boundaries

In scope:

- `core` `SpecPreflight` output and its specs;
- `auto-fix-issue/steps/dispatch_agents.md`, `review_and_redispatch.md`, and `run.md` (Steps 2b, 3, 4 and 5, Failed exits);
- `docs/agents/architecture/spec-pipeline.md`.

Out of scope:

- re-dispatches driven by PR comments in `auto-resolve-issue/steps/handle_comment.md` (follow-up: #1000);
- per-agent part lists in plans;
- PR-body notes;
- any orchestrator change (they already handle the prefix).

### Edge cases

- **No pointer (rule 2):** `HUB=` is empty and the behaviour is unchanged.
- **Single-file hub:** no `PART=` lines; read the hub only.
- **Resume straight into Step 5:** Step 2b always re-runs first, so `HUB`/`PART` are available.
- **Divergence after other agents have committed:** the run fails and the commits stay on the branch (see above).
- **Multi-line divergence description:** the specialist is told to keep it on one line. The architect collapses any newlines before passing the summary on.

### Backward compatibility

The preflight's existing two lines are unchanged, and the new lines only follow them. Issues without a spec dispatch exactly as before. No orchestrator contract changes, because the `spec scope divergence:` prefix is already part of it.

### Testing strategy

- `core` Jest specs for `SpecPreflight`:
  - `HUB=` plus `PART=` lines on 6a and 6b, in order;
  - an empty `HUB=` on rule 2;
  - neither line on any `fail` row;
  - a single-file hub with no `PART=` lines.
- The skill markdown changes go through `skill-reviewer`.

### Performance & security

- The only paths a specialist is pointed at are resolver-validated ones from the preflight. No path is taken from the issue body or parsed out of hub text by the skill.
- There's no extra network call: the preflight already fetches the issue body.

### Migration / interaction / root folders

- No per-repo migration.
- No user interaction (the skill is autonomous).
- No new root-level folder.

## Benefits

- Implementations follow the technical contract the spec declares, not only what the plan carried over.
- Conflicts between spec and plan surface as an explicit, machine-recognised failure instead of being resolved silently.
- Specialists only read paths the resolver has validated.
