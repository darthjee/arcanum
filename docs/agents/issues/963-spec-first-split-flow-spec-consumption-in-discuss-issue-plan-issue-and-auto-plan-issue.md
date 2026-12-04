# Issue: Spec-first split flow: spec consumption in discuss-issue, plan-issue and auto-plan-issue

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [dialogue.md#precedence-rule](docs/agents/specs/spec-first-split-flow/dialogue.md#precedence-rule), [dialogue.md#automation-behaviour](docs/agents/specs/spec-first-split-flow/dialogue.md#automation-behaviour) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #3, #4, #11

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

Spec consumption in `discuss-issue`, `plan-issue` and `auto-plan-issue`: on a pointer-carrying issue they resolve the spec, read the hub and its parts before planning, apply the precedence rule (the spec wins on technical detail, the issue on scope and intent), and in automation fail explicitly on `not_ready`.

### Scope
**In:**
- Spec consumption in `discuss-issue`, `plan-issue` and `auto-plan-issue` (skill prose only; `spec_resolve.sh` and `spec_dialogue.sh` already exist from #961/#962).
- Passing the `auto-plan-issue` spec failure on through `auto-resolve-issue` and `auto-fix-all` (spec [dialogue.md#automation-behaviour](docs/agents/specs/spec-first-split-flow/dialogue.md#automation-behaviour)) — no sibling issue of #945 covers it.
- Recording the spec in the plan, so the implementation (which does not call the resolver) still gets it.
- Updating `docs/agents/architecture/cross-skill-references.md` (its "future callers" sentence) for the new callers.

**Out:**
- No new script or native command (only an `--extra-path` option on `commit_plan.sh`).
- `auto-fix-issue` spec consumption (#939).
- `arcanum-split-issue` as a dialogue caller (#967); "blocked by" ordering (#966).
- `monitor-issues` / `auto-rewrite-issue` (they never plan; only the push guard binds them).

### Dependencies
- **Blocked by:** Spec-first split flow: shared spec resolver; Spec-first split flow: shared spec dialogue (spec_dialogue).
- **Blocks:** #946 (fold).
- The "blocked by" links are created by #945 after the push.

## Problem
The spec-first split flow (#938) gives issues a canonical `**Spec hub:**` pointer, and #961/#962 shipped the resolver (`spec_resolve.sh`) and the shared dialogue (`spec_dialogue.sh`, caller step `discuss-issue/steps/spec_dialogue.md`). Nothing calls them yet: `discuss-issue`, `plan-issue` and `auto-plan-issue` ignore a declared spec, so a plan can be written without the technical contract the issue asserts, and automation has no way to fail explicitly when the spec is not ready.

## Expected Behavior
- (spec #3) An issue with a valid pointer leads `plan-issue` to read the hub before planning.
- (spec #4) An issue whose pointer file is absent, and whose path has no deletion history, produces the "generation has not run" verdict and blocks automation with an explicit reason.
- (spec #11) `auto-plan-issue` never prompts. On `not_ready` it fails explicitly.
- `discuss-issue` and `plan-issue` run `spec_dialogue` on `not_ready`, and `auto-plan-issue` never prompts.
- The manual acceptance check for criterion 3 in `testing.md` passes.

## Solution
### Where it runs
- **`discuss-issue`**: in `steps/discuss_and_save.md`, right after "1. Get the starting content" and before "2. Initial evaluation", follow `steps/spec_dialogue.md` with `--context discuss`.
- **`plan-issue`**: in `steps/file_definition.md`, right after reading `ISSUE_FILE` (on both the new-plan and the `PLAN_EXISTS=true` paths, since the existing plan may be revised), follow `../discuss-issue/steps/spec_dialogue.md` with `--context plan`, before `identify_project_folder.md`.
- **`auto-plan-issue`**: in `steps/run.md`, a new "Resolve the spec" sub-step at the end of Step 1, only when `PLAN_EXISTS=false` (the "plan already exists" exit plans nothing). It calls the non-interactive `../arcanum/_lib/spec_resolve.sh "$REPO_PATH" <id>` — never `spec_dialogue.sh`, whose exit-4 fallback would end in an `AskUserQuestion`.

On `STATE=ready` every consumer reads the hub, then each `PART=` in order, before any discussion question, codebase exploration or plan text. On `STATE=none` nothing changes (today's behaviour).

### Handling each outcome
Interactive (`discuss-issue`, `plan-issue`), from `spec_dialogue.md`'s returned choice:
- `ready` (directly or after `restore`/`fix`/`repoint`/`add_pointer`): read hub and parts, continue.
- `proceed`: continue without the spec for this session only; nothing is written to the issue, the pointer or any state file.
- `abort` (including a dismissal, exit 130): end with a `declined` report naming the spec path; no label change, no next-step offer.
- `write`: end with a `declined` report that names the exact `PATH=` the spec must be written at. The user writes and commits the spec (by hand, or through its generation issue), then re-runs the skill. The skill never writes the spec itself, and never plans against an uncommitted spec it wrote.
- Resolver/dialogue exit 1: the step fails with the skill's normal `failed` report.

Automated (`auto-plan-issue`):
- `STATE=not_ready`: **fail with** `resolve spec`, summary `spec not ready: <reason> at <path>` (plus "generation has not run yet" / the deletion commit when the evidence has it). The fixed `spec not ready:` prefix is what the automation callers key on.
- `spec_resolve.sh` exit 1: **fail with** `resolve spec` with the error (an ordinary failure, not `spec not ready:`).
- `warnings[]` entries: recorded in the plan's Notes; interactive skills relay them to the user.

### Restored spec files
- `restore` leaves the spec files uncommitted (`RESTORED=` lines). They are committed **together with the plan**: the plan commit on `issue-<id>` stages the restored paths alongside `PLAN_DIR`, so the spec ships in the implementation PR and `auto-fix-issue` sees it on a clean checkout.
- This applies wherever a plan is committed after a restore: `plan-issue`'s commit, and `discuss-issue`'s nested planning path. `commit_plan.sh` (`auto-plan-issue/scripts/`) gains an optional way to stage extra paths (e.g. repeated `--extra-path <p>`), each confined to `docs/agents/specs/`.
- If `discuss-issue` ends without planning, the restored files stay uncommitted and its closing report says so. A later `plan-issue` resolves them as `ready` from the working tree, but cannot tell they were restored, so the user commits them (the report's warning says this).

### Precedence rule in practice
- The spec wins on technical detail, silently: plans follow the spec's contracts, names and shapes even when the issue words them differently.
- The issue keeps scope and intent. A **scope** divergence (the spec requires work the issue excludes, or the issue asks for something the spec rules out) is never resolved by the consumer:
  - `discuss-issue` raises it as a clarifying question in its question round;
  - `plan-issue` raises it in "Discuss the issue with the user" before writing the plan;
  - `auto-plan-issue` cannot ask, so it fails with `spec scope divergence: <one-line description>` — consistent with "automation does not decide under ambiguity". Differences in detail are not divergences and never fail.

### Automation pass-on
- `auto-resolve-issue/steps/process_one_issue.md`: when the nested plan step's `FINISH_SUMMARY` starts with `spec not ready:` or `spec scope divergence:`, report a new `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` instead of `OUTCOME=blocked` (which prompts for Retry/Skip).
- `auto-fix-all`: on `OUTCOME=spec-blocked`, record the reason and path, `queue.sh pop`, and continue with the next id — no prompt, no retry counter, no requeue.
- `auto-resolve-issue`: on `OUTCOME=spec-blocked`, end with a `failed` report carrying the reason — no prompt.
- Both SKILL.md agent prompts list the new outcome.

### discuss-issue → planning handoff
- When discussion moves on to planning in the same session (nested `auto-plan-issue/steps/run.md`), the spec is resolved again; on `ready` that only costs a re-read.
- If the user chose `proceed` during discussion, `discuss-issue` passes `SPEC_PROCEED=true` to the nested run alongside `NESTED=true`. With it, `auto-plan-issue` does not fail on `not_ready`; it plans without the spec and records "planned without the declared spec at `<path>` by user choice in discuss-issue" in the plan's Notes. `SPEC_PROCEED` is a session flag only, never persisted.
- `proceed` cannot survive a context clear, so after a `proceed` `discuss-issue` ignores `CLEAR=true` and takes the nested (in-place) planning path, with a one-line notice saying why.

### Recording the spec in the plan
Both plan templates (`plan-issue/steps/write_and_confirm.md`, `auto-plan-issue/steps/write_plan.md`) gain, when the spec was read, a `**Spec hub:**` reference in `## Context` plus a list of the hub/part sections each step relies on, and a line telling implementers that the spec wins on technical detail. Since `auto-fix-issue` does not call the resolver (#939), this is how the spec reaches the specialists.

### Edge cases
- No pointer (`STATE=none`): silent, unchanged behaviour (backward compatible).
- Shallow clone / no git (`history: unknown`): still `not_ready`; never "generation has not run yet"; Restore not offered (resolver's own rule).
- Single-file hub: no `PART=` lines; read the hub only.
- `plan-issue` on an issue whose plan already exists still resolves, because revising the plan is planning.

### Testing strategy
- The only new code is `commit_plan.sh --extra-path`, with a spec for staging the extra paths and refusing any path outside `docs/agents/specs/`.
- The script-side behaviour of criteria #4 and #11 is already covered by the `spec-resolve` and `spec-dialogue` specs from #961/#962.
- `skill-reviewer` checks that every `spec_dialogue.sh` call path handles exit 4 via the shared step, and that `auto-plan-issue` never reaches a prompt.
- The manual acceptance check for criterion 3 in `testing.md` is run and passes.

### Other concerns
- **Backward compatibility:** issues without a pointer behave exactly as today.
- **Performance & security:** one extra `gh` fetch and a `git log` per run; path confinement, symlink rejection and part validation stay in the resolver.
- **Migration needed?** No — skill prose only; no repo artifact changes shape.
- **Script change:** only the `--extra-path` option on `commit_plan.sh` (with its spec).
- **Script-driven interaction:** reuses `spec_dialogue.sh` through `discuss-issue/steps/spec_dialogue.md` (TTY-first with `AskUserQuestion` fallback); no new script.
- **New root-level folder?** No.
- **Alternatives:** running `spec_dialogue.sh` in `auto-plan-issue` was rejected (its no-TTY fallback asks the user); persisting `proceed` across a context clear was rejected (the spec makes it session-only).

Likely agents: skill-writer (skill prose in the five skills), scripter (`commit_plan.sh --extra-path`), architect (`cross-skill-references.md`).

## Benefits
- Plans for pointer-carrying issues are built on the spec, and the spec reaches the implementation through the plan.
- Automation never plans against a missing or contradicted spec, and never prompts or silently continues; the queue keeps moving.
- Issues without a pointer are unaffected.
