# Documentation
1. **`docs/agents/architecture/issue-tags.md`**: add a "Spec type labels" section after the tag descriptions. It states:
   - that these are **not** pipeline tags and are absent from `tags.sh` / `Tags.js`;
   - the canonical table (type key, label, colour);
   - that they are permanent: set once when a split pushes the issue, never removed or swapped, and kept on closed issues;
   - which issues carry them: `Spec Implementation` only on implementation issues created by a Flow B or spec-driven split, and Flow C issues and their further-split sub-issues carry none;
   - that they are never inherited: both spawn paths strip them;
   - where the lists live: `SpecTypeLabels.js` with its bash list `spec_type_labels.sh`, kept in sync by the parity spec;
   - how the applier works: create on demand, reuse an existing spelling, never recolour;
   - provisioning: `/init-claude` defaults plus the two pending `next/` migrations, cited by their specific `next/NNN` ids per `per-repo-migrations.md` ("Referencing pending migrations");
   - that existing issues are not backfilled.
2. **`docs/agents/specs/spec-first-split-flow/specs.md`**: in `## Open points`, mark "Canonical issue-type label names" resolved, linking to the new `issue-tags.md` section. Do **not** write the literal label names into any spec part: `reentrancy.md` keeps naming them only as "the implementation-split type label" and "the fold type label".
3. **`core/lib/utils/spec-hub/` docs**: if an index or README lists the spec-hub modules, add `SpecTypeLabels` and `SpecTypeLabelApplier` to it.

## Files to Change
- `docs/agents/architecture/issue-tags.md`: new "Spec type labels" section.
- `docs/agents/specs/spec-first-split-flow/specs.md`: mark the open point resolved.
