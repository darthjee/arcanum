# Issue: Spec preflight in auto-fix-issue

## Description

Part of #939 (spec consumption in `auto-fix-issue`). `auto-fix-issue` follows the plan and never calls the shared spec resolver, so it can implement against a spec that is missing, not ready, or changed since planning.

This matters most for issues whose plan already exists: `auto-plan-issue` exits "plan already exists" without resolving the spec, so the fix step is the first gate for them.

Add a spec preflight to `auto-fix-issue`, run after checkout and before dispatch, and let the orchestrators handle its failures.

### Out of scope

- What specialists are told about the spec (#995).
- Automatic re-planning on drift (decided against in #939).
- A re-plan/re-stamp recovery path for stale plans (#997).

### Dependencies

Depends on #993 (spec revision stamp and drift check), now closed.

## Problem

`auto-fix-issue` implements whatever the plan says without re-checking the spec the issue declares. If the spec was deleted, became partial, was swapped for another hub, or was edited after the plan was written (#993 now stamps its revision), the specialists still implement against a stale or missing technical contract, and nothing in the pipeline stops them. Issues planned earlier are the most exposed: `auto-plan-issue` skips spec resolution when a plan already exists, so nothing checks the spec at all before implementation.

## Expected Behavior

### Verdict rules, in order

1. Resolver `not_ready` → `fail`, `spec not ready: <REASON> at <path>; <MESSAGE>`, the same format and the same formatter as `auto-plan-issue`.
2. Resolver `none`, and the plan has no `Spec:` line → `ok` (current behaviour).
3. Resolver `none`, but the plan has a `Spec:` line (the pointer was removed from the issue after planning) → `fail`, `spec changed since planning: <plan's hub path>`.
4. Resolver `ready`, and the plan has no `Spec:` line → `fail`, `spec changed since planning: <issue's hub path>`.
5. Resolver `ready`, and the plan's `Spec:` hub differs from the issue's hub → `fail`, `spec changed since planning: <issue's hub path>`.
6. Resolver `ready` and the hubs match, then by `spec_drift` state:
   - `none` → `ok`.
   - `changed` → `fail`, `spec changed since planning: <path>`.
   - `unstamped` (a plan written before #993) → `ok`. The plan was built from this hub, which resolves ready; only a change can't be detected. Existing plans are not migrated (see #993).
   - `missing` can't happen once the resolver says `ready` on the same hub. If it does, fail with `spec changed since planning: <path>` (fail closed).
   - An exit 1 from drift or resolver (e.g. reason `invalid`) is a command error, not a spec verdict.

A plan planned without its spec by user choice in `discuss-issue` (the `SPEC_PROCEED` path) is **not** exempt. If the spec is still `not_ready` at fix time, rule 1 fails it. If it became `ready`, rule 4 fails it. The proceed choice is per-session and never persisted, and the fix step (often unattended) does not inherit it. To continue, fix the spec or remove the pointer from the issue.

### Recovery hint

After the fixed prefix, every `spec changed since planning:` summary gets a recovery hint: `spec changed since planning: <path>; delete docs/agents/plans/<id>/ and re-plan`. Callers match on the prefix only, so the hint is free to change. A proper re-plan/re-stamp path is tracked separately in #997.

## Solution

### Approach

Add one native command, `spec-preflight` (`core/lib/commands/shared/SpecPreflight.js`), reached through a thin shim `arcanum/_lib/spec_preflight.sh <repo_path> <id> <plan_dir>` with the same shape as `spec_resolve.sh` and `spec_drift.sh`. It composes the existing resolver (`SpecResolver`) and drift check (`SpecDrift`) and returns a single verdict, including the exact failure summary string. The skill markdown only runs it and acts on the verdict.

Why not chain `spec_resolve.sh` and `spec_drift.sh` and compare the hub paths in the skill markdown: that would put deterministic branching and string formatting in a skill, against the project's rule that such logic belongs in scripts. A single command also keeps the `spec not ready:` summary identical to the one `auto-plan-issue` builds, because both use one formatter. `SpecFoldCheck` is the precedent for a composed native preflight.

Output (`KEY=value`, exit 0 for every verdict, exit 1 with `arcanum: <message>` on error):

```text
PREFLIGHT=ok|fail
SUMMARY=<exact failure summary, empty when ok>
```

### `auto-fix-issue`

- Run the preflight after Step 1 (bootstrap the branch), before Step 3, on **every** run, resumes included. Step 1 already re-runs on every resume except `pr_published`, and the preflight goes with it. A spec can change between a failed run and its resume, and the preflight is cheap and stateless. It adds no `issue_state` step value.
- `pr_published` resumes skip it, as they skip everything else.
- On `fail`, **fail with** `spec preflight` and pass `SUMMARY` to `finish_report.sh --summary` **exactly as written**, as the whole summary (not wrapped in `<step> failed: …`), so callers can match on the prefix. Add `--nested` with `NESTED=true`, as for every other failed exit.
- Exit 1 from the command → **fail with** `spec preflight` and the error, in the normal `<step> failed: <reason>.` form, with no spec prefix (the same as `auto-plan-issue`'s `resolve spec` error).
- On failure, the `issue-<id>` branch and any commits from an earlier interrupted run stay as they are. Nothing is reverted.

### Orchestrators (`auto-resolve-issue`, `auto-fix-all`)

- `auto-resolve-issue/steps/process_one_issue.md` Step 4 (implement): when `FINISH_SUMMARY` starts with `spec not ready:`, `spec scope divergence:` or `spec changed since planning:`, report `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` instead of `OUTCOME=blocked`. `spec scope divergence:` is recognised here too so that #995 can emit it from the fix step without touching the orchestrators again.
- Step 3 (plan) keeps its two prefixes: the plan step never emits `spec changed since planning:`.
- `auto-resolve-issue/SKILL.md` and `auto-fix-all/SKILL.md`: the `spec-blocked` outcome text says "the plan or fix step", and lists `spec changed since planning: <path>` as a third cause. The handling stays the same: no question to the user, no retry, no requeue, no label change, and the reason is reported. `auto-fix-all` lists the id as `skipped (spec blocked)`.
- Labels: from the fix step the issue keeps `working` (the `fetched`→`working` swap has happened), the same as the existing fix-step `blocked` outcome. Update the "tags not swapped" wording so it applies to the plan step only.

### Testing

- `core/spec`: unit specs for `SpecPreflight` covering every verdict rule above: `none`/no Spec, `none`/Spec present, `not_ready` (each reason, summary text identical to `auto-plan-issue`'s), `ready`/no Spec, hub mismatch, drift `none`/`changed`/`unstamped`, the recovery hint, and the error paths. Reuse the fixtures of `SpecResolve`/`SpecDrift` specs.
- Register the entrypoint as native-only in `arcanum/_lib/migration-status.json` and add the shim to the existing shim checks, as for `spec_drift.sh`.
- Skill changes are checked by `skill-reviewer`: the logic stays in the script, and the summary is passed through verbatim.
- Document the preflight in `docs/agents/architecture/spec-pipeline.md` (the "Plan stamp and drift check" section ends with "`auto-fix-issue`'s use of it is defined by #994"), plus `auto-fix-issue`'s architecture/skill docs.

### Other concerns checked

- **Backward compatibility**: issues with no spec pointer and plans with no `Spec:` line behave exactly as today. Unstamped plans pass (see rule 6).
- **Migration**: none. No config or file shape changes, and plans are not migrated.
- **Performance & security**: reads stay within the resolver's allowlist (an `invalid` pointer is never read), and the command adds no new file access. One extra `gh` issue read per fix run.
- **Script-driven interaction**: no prompts, and a single script owns the logic (see Approach).
- **New root-level folder**: none.
- **Agents**: `node` (native command + specs), `scripter` (shim, migration-status), `skill-writer` (skill/orchestrator markdown), `architect` (docs).

## Benefits

- The fix step never implements against a spec that is missing, incomplete, or changed since planning.
- Spec failures from the plan or fix step reach the user the same way: one recognisable prefix, no prompts or retries in unattended runs.
- A single native command owns the rules and the message text, so `auto-plan-issue` and `auto-fix-issue` can't diverge.
