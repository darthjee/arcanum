# Issue: Split generation template contradicts the bare #N rule for Folded by

## Problem

`arcanum-split-issue/templates/generation.tmpl.md` tells the implementer to set the hub's `**Folded by:**` to "the sub-issue of #N that carries the fold type label" and never to write a literal issue number.

`docs/agents/specs.md` requires a bare `#N` there, and both `spec_fold_check` and the spec-driven split reject any other value. A hub written as the template says needs a manual fix later (as in #1034).

## Expected Behavior

The generation issue body names the fold issue, or tells the implementer to look it up and write it as a bare `#N`. The template and `docs/agents/specs.md` agree.

## Solution

Stamp the fold issue's number into the generation issue's body after the sub-issues are pushed.

- `arcanum-split-issue/templates/generation.tmpl.md` tells the implementer to write `**Folded by:**` as the bare `#N` of the fold issue, and drops the "never write a literal issue number" instruction. The fold issue reference sits between fixed markers, with a readable default: `<!-- fold-issue -->the sub-issue of #%%PARENT%% labelled `Spec Fold`<!-- /fold-issue -->`. The acceptance criterion asks for a bare `#N` too.
- `spec_flow_link` (`core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js`) already knows the generation and fold issue numbers. In Flow A and Flow B it reads the generation issue's current body, replaces the marked span with the fold issue's `#N` and updates the issue.

## Scope

- In: the generation template, the link step, its specs, and the docs that describe them (`docs/agents/architecture/spec-pipeline.md` and the split skill's steps).
- Out: the `**Folded by:**` rule in `docs/agents/specs.md`, `spec_fold_check` and the spec-driven split, which stay as they are. Flow C and the spec-driven split create no generation issue.

## Alternatives considered

- **Only reword the template so the implementer looks the number up.** Smaller, but it leaves a deterministic lookup to the implementer. It is kept as the default text inside the markers.
- **Create the fold issue first.** Rejected: it breaks the rule that the sub-issue count order matches the dependency order.
- **Relax the bare `#N` rule to accept a description.** Rejected: both consumers need a number.

## Edge cases

- A body without the markers (a draft generated before this change, or edited by hand) is left unchanged, with no error.
- Re-running the link step is safe: once the number is stamped, stamping it again changes nothing.
- A failed read or update fails the link step like a failed label or dependency does: the manifest is kept and a re-run finishes the work. Until then the default text still tells the implementer how to find the number.
- The `**Spec hub:**` pointer line must survive the body update unchanged.

## Compatibility and migration

No migration: the template and the command ship with arcanum itself, and no consuming-repo file changes shape. No open generation issue carries the old wording.

## Testing

Specs in `ArcanumSplitIssueSpecFlowLink_spec.js`: the number is stamped in Flow A and Flow B, a body without markers is not updated, a re-run is a no-op, the pointer line is preserved, and a failed update keeps the manifest.

## Performance and security

One extra issue read and one update per split. The stamped value is a validated issue number.
