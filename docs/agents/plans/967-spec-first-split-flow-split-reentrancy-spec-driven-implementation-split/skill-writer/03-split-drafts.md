# Drafts, check and confirm in split.md

Relies on: [reentrancy.md#mode-trigger](../../../specs/spec-first-split-flow/reentrancy.md#mode-trigger) (pointer copy), [reentrancy.md#recursion-guard](../../../specs/spec-first-split-flow/reentrancy.md#recursion-guard), [reentrancy.md#dependency-links](../../../specs/spec-first-split-flow/reentrancy.md#dependency-links).

In `arcanum-split-issue/steps/split.md`:

- The routing at the top uses `spec_flow_prompt.sh --recorded`. Route by mode first: the mode comes from the `detect` output this run already printed. If the dispatch must be re-derivable on resume, re-run `spec_split_mode.sh ... detect`, which is idempotent.
- **New subsection, "Pointer copy (`MODE=normal_pointer`)":** generate the drafts exactly as in Flow C, then run `../scripts/spec_flow_draft.sh "$REPO_PATH" <id> stamp <FILE>` on each draft. Flow C's own text is untouched.
- **New subsection, "Spec-driven drafts (`MODE=spec_driven`)":**
  - Each draft uses `../templates/implementation.tmpl.md`, then `spec_flow_draft.sh ... type <FILE> implementation`, which stamps the pointer.
  - Update that template's leading note so it says it is used for Flow B and spec-driven splits.
  - Once all drafts exist, record each confirmed dependency edge with `spec_flow_draft.sh ... edge <blocked> <blocker>`.
- **Check the shape of the set:** the existing `spec_flow_draft.sh check` call now covers spec-driven (types, coverage titles matching draft titles, and no gaps). Document its spec-driven `REASON=` cases, and go back to the dialogue or the drafts until it passes.
- **Summarize and confirm:** in spec-driven mode, the summary also shows the hub path once, the Coverage table (units → titles or waivers), the dependency order, and the fold issue from the hub's `**Folded by:**`.

## Files to Change
- `arcanum-split-issue/steps/split.md` — the pointer-copy and spec-driven subsections, and the confirm summary.
- `arcanum-split-issue/templates/implementation.tmpl.md` — the template-note wording.
