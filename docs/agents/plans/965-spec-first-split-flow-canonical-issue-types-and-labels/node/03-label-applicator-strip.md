# Strip type labels in LabelApplicator
In `core/lib/utils/issue/LabelApplicator.js` (the Node spawn path's parent-label carry-over), add a second filter after the pipeline-tag filter: `.filter((label) => !SpecTypeLabels.isTypeLabel(label))`. Update the class and `apply` JSDoc to say that spec type labels are also stripped, so a sub-issue never inherits one (the `reentrancy.md` rule: "an implementation issue does not carry the implementation-split type label").

Extend `core/spec/lib/utils/issue/LabelApplicator_spec.js` with this case: the parent has `Spec Split`, `spec fold` (different casing), `Planning`, `Feature`. The resulting `gh issue edit` call carries exactly `--add-label Feature --add-label Spawned`. The existing cases must still pass unchanged.

## Files to Change
- `core/lib/utils/issue/LabelApplicator.js`: import `SpecTypeLabels`, filter type labels out, update the JSDoc.
- `core/spec/lib/utils/issue/LabelApplicator_spec.js`: new type-label strip case.
