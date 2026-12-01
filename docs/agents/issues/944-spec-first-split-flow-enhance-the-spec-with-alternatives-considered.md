**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)

## Context
Parent epic: #938 (Spec-first split flow for `arcanum-split-issue`). This epic runs through the flow it introduces (Flow A). The full design decisions live in #938. This is a **spec enhancement** issue. It refines the spec hub created by the generation issue.

## Task
Record in the spec the alternatives that were weighed for each key decision, and why each was rejected:
- pointer shape (plain key, dedicated section, HTML comment) and link target (blob URL, bare path);
- preservation mechanism (per-skill prompt instructions versus the shared push guard; always refuse or always re-insert versus re-insert on drop and refuse on change);
- ordering mechanism (a body `Depends on` line, a spec-readiness gate only, refusing at push, auto-reordering, waiting at pop);
- fold map ownership (decided at fold time, hub suggests and fold confirms) and provenance form (HTML comment, central fold log);
- migration approach (a new standalone migration versus amending the pending `next/` ones).

## Notes
This is design-time context only. Per the fold rules, it is marked `drop` in the `## Fold map` and is not carried into `docs/agents`.

## Acceptance criteria
- Every key decision in the spec has its rejected alternatives and reasons recorded.

## Spec status
When this issue closes and no other spec enhancement issue (#941–#944) is still open, set the hub's `Status` to `Ready` and update the Status column of the spec's row in `docs/agents/specs.md`, in the same PR. Otherwise, leave it at `Drafting`.

## Dependencies
Blocked by: the spec generation issue. Blocks: the implementation-split issue.


## Scope

**In scope.** A new part, `alternatives.md`, with one section per decision, each listing the options considered, the one chosen, and why each other option was rejected:

1. **Pointer:** shape (plain key, dedicated section, HTML comment) and link target (blob URL, bare path).
2. **Preservation:** mechanism (per-skill prompt instructions versus the shared push guard) and policy (always refuse or always re-insert versus re-insert on drop and refuse on change).
3. **Ordering:** a body `Depends on` line, a spec-readiness gate only, refusing at push, auto-reordering, waiting at pop.
4. **Fold:** map ownership (decided at fold time versus hub suggests and fold confirms) and provenance form (HTML comment versus a central fold log).
5. **Migration:** a new standalone migration versus amending the pending `next/` ones.

**Also covered, only where the existing parts already state a rejected option.** The resolver and safety criterion (`resolver.md`), the shared dialogue and precedence rule (`dialogue.md`) and reentrancy (`reentrancy.md`). No alternative is invented for these; a decision with no recorded rejected option is not given a section.

**Linked, not repeated.** The flow-choice and interaction alternatives already live in `interaction.md`; `alternatives.md` links to them.

**Out of scope.** Changing any decision. If writing a rejection exposes a weak decision, it is raised as a separate issue.
