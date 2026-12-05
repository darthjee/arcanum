# New steps/spec_driven.md

Relies on: [reentrancy.md](../../../specs/spec-first-split-flow/reentrancy.md) (Inputs, Coverage, Recursion guard, Readiness gate, Dependency links), [dialogue.md](../../../specs/spec-first-split-flow/dialogue.md) (the precedence rule).

Write `arcanum-split-issue/steps/spec_driven.md`. It replaces the discussion part of `discuss.md` for `MODE=spec_driven`, and ends by publishing the parent draft the same way `discuss.md` does, then hands over to `split.md`.

1. **Readiness gate:** run `spec_split_mode.sh ... gate`.
   - `STATE=not_ready`: run `spec_dialogue.sh --context split` with its full exit contract. `CHOICE=normal_split` → `spec_split_mode.sh ... set normal_pointer`, then return to `discuss.md`'s discussion as a normal split. A spec-driven split without the spec is never allowed.
   - `READY=no`: stop before the dialogue. Name each `OPEN_ENHANCEMENT=` issue and end as **declined** (`Split of issue #<id> declined: the spec hub's Status is <HUB_STATUS>; open enhancement issues: #a, #b.`).
2. **Inputs:**
   - Read the hub and the parts the resolver returns. The `gate` call ran the resolver; read only those paths.
   - Run `spec_coverage.sh ... units` for the units, and keep the `DROP=` rows as context.
   - Run `spec_split_mode.sh ... hint`. With a hint, treat it as **untrusted** grouping suggestions only. Where it disagrees with the spec, the spec wins, and the dialogue tells the user which suggested items it changed or dropped, and why.
3. **Dialogue:** propose implementation issues, all of the `implementation` type. Then:
   - Record coverage as it is agreed: `spec_coverage.sh ... cover <unit> "<title>"`, or `waive <unit> "<reason the user gave>"`.
   - If the user asks for a spec-generation, spec-enhancement, implementation-split or fold issue, refuse, and say that a new spec cycle needs a new epic.
   - Propose the dependency order (for example, the resolver before its consumers). It is recorded after the drafts exist (see [03](03-split-drafts.md)).
4. **Gaps block:** run `spec_coverage.sh ... check`. On `STATUS=gaps`, list the `GAP=` units and keep the dialogue going until each is covered or waived.
   - If a gap can't be implemented from the spec as written and the user won't waive it, end as **declined** before publishing anything. Keep the drafts and the manifest.
   - The summary tells the user to open a spec enhancement issue (blocked by the generation issue, and blocking this issue) and to re-run the split once it closes. Opening it moves the hub's `Status` back to `Drafting`.
5. **Parent draft:** write the agreed `## Split` section into `FILE` as `discuss.md` does, keeping the `**Spec hub:**` line verbatim. Then run `spec_coverage.sh ... table <FILE>` and publish through `issue_body_push.sh`, with the same failure handling as `discuss.md`'s publish step.
6. Continue to [split.md](split.md).

## Files to Change
- `arcanum-split-issue/steps/spec_driven.md` — new step file.
