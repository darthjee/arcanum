# Issue templates

Create one body template per issue type under `arcanum-split-issue/templates/`, named after the type key from `SpecTypeLabels` (#965), so `implementation_split` uses an underscore. Follow the per-skill `templates/` convention used by `discuss-issue`, `init-claude` and `auto-fix-all`. Each template is a section skeleton (`## Context`, `## Acceptance criteria`, `## Dependencies` and so on, matching today's sub-issue bodies), plus the instructions specific to its type. Do **not** put the pointer line in any template: `spec_flow_draft.sh type` stamps it.

- `generation.tmpl.md`:
  - Create the hub and its parts at the path in the issue's pointer.
  - Set the hub `Status` to `Drafting`, or to `Ready` when the set has no enhancement issues.
  - Add the row to `docs/agents/specs.md`.
  - Set `**Folded by:**` to "the sub-issue of #<parent> that carries the fold type label". Never hard-code a number.
- `enhancement.tmpl.md`:
  - Refine the named part or parts.
  - The enhancement that closes last sets `Status: Ready`.
- `implementation_split.tmpl.md` (Flow A):
  - Run `/arcanum-split-issue` on this issue once the hub is `Ready`. That is the spec-driven split, #967.
  - Set `Status: Implementing`.
- `implementation.tmpl.md` (Flow B):
  - The hub is the technical source of truth.
  - Carry the `**Implements:**` links to its sections.
- `fold.tmpl.md`:
  - Fold the durable content into `docs/agents`, remove the spec and update the index, following `fold.md`'s step order.
  - Run the `spec_fold_check` preflight (#946).

Add a short note at the top of each template saying which step uses it and that the pointer is stamped by a script.

## Files to Change

- `arcanum-split-issue/templates/generation.tmpl.md` — new.
- `arcanum-split-issue/templates/enhancement.tmpl.md` — new.
- `arcanum-split-issue/templates/implementation_split.tmpl.md` — new.
- `arcanum-split-issue/templates/implementation.tmpl.md` — new.
- `arcanum-split-issue/templates/fold.tmpl.md` — new.
