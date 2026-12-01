# Plan: Spec First Split Flow Enhance The Spec With Alternatives Considered

Issue: [944-spec-first-split-flow-enhance-the-spec-with-alternatives-considered.md](../../issues/944-spec-first-split-flow-enhance-the-spec-with-alternatives-considered.md)

## Overview
Add a design-time part, `alternatives.md`, to the spec-first-split-flow hub. It records, per key decision, the options that were weighed, the one chosen, and why each other option was rejected. It is wired into the hub and marked `drop` in the fold map. No decision changes. This is a documentation-only change, owned by the architect (no specialist agent covers `docs/agents/specs/`).

## Context
Parent epic #938. The spec hub is `docs/agents/specs/spec-first-split-flow/specs.md`. The parts for #941–#943 already exist. `interaction.md` already records the rejected alternatives for flow choice and the interaction scripts, so `alternatives.md` links to it instead of repeating it.

## Implementation Steps

### Step 1 — Write `alternatives.md`
Create `docs/agents/specs/spec-first-split-flow/alternatives.md`, one section per decision. Each section lists the options considered, the chosen one (linking to the owning part), and a reason for each rejection. Source the reasons from the owning parts and the #938 design decisions; never invent an alternative nobody weighed.

1. **Pointer** ([pointer.md](../../specs/spec-first-split-flow/pointer.md)): shape (plain key, dedicated section, HTML comment) and link target (blob URL, bare path).
2. **Preservation** ([guard.md](../../specs/spec-first-split-flow/guard.md)): mechanism (per-skill prompt instructions versus the shared push guard) and policy (always refuse, always re-insert, versus re-insert on drop and refuse on change).
3. **Ordering** ([ordering.md](../../specs/spec-first-split-flow/ordering.md)): a body `Depends on` line, a spec-readiness gate only, refusing at push, auto-reordering, waiting at pop.
4. **Fold** ([fold.md](../../specs/spec-first-split-flow/fold.md)): map ownership (decided at fold time versus hub suggests and fold confirms) and provenance form (HTML comment versus a central fold log).
5. **Migration** ([migration.md](../../specs/spec-first-split-flow/migration.md)): a new standalone migration versus amending the pending `next/` ones.
6. **Only where the existing parts already state a rejected option**: resolver and safety criterion (`resolver.md`), the shared dialogue and precedence rule (`dialogue.md`), and reentrancy (`reentrancy.md`). A decision with no recorded rejected option gets no section.
7. A short closing section linking to the alternatives already in `interaction.md` (flow choice, the split's question, the resolver dialogue scripts).

Use relative links like the other parts do, and keep the file free of status lines and TODOs.

### Step 2 — Wire the hub and set the status
In `docs/agents/specs/spec-first-split-flow/specs.md`:
- Add `alternatives.md` to `## Parts`.
- Add a line to `## Key decisions` pointing at it.
- Remove the #944 line from `## Open points`.
- Add a fold-map row: `alternatives.md` → `drop` (design-time context; rejected alternatives are not carried into `docs/agents`).

Then check that #941, #942 and #943 are closed or merged (`gh issue view`). If no other spec enhancement issue is still open, set the hub's `Status` to `Ready` and update the Status column of the spec's row in `docs/agents/specs.md` (line 39) to `Ready`. Otherwise leave both at `Drafting`.

## Files to Change
- `docs/agents/specs/spec-first-split-flow/alternatives.md` — new part with the rejected alternatives per decision.
- `docs/agents/specs/spec-first-split-flow/specs.md` — Parts, Key decisions, Open points, fold map and (conditionally) `Status`.
- `docs/agents/specs.md` — Status column of the spec's row (conditionally `Ready`).

## Notes
- Every `Fold map` entry must exist: the fold's completeness check refuses an unmapped part, so the `drop` row is required.
- If writing a rejection exposes a weak decision, raise a separate issue instead of editing the decision here.
- No CI job applies; this is documentation only.
