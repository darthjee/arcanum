# spec-flow-draft spec-driven branch

Relies on: [reentrancy.md#recursion-guard](../../../specs/spec-first-split-flow/reentrancy.md#recursion-guard), [reentrancy.md#mode-trigger](../../../specs/spec-first-split-flow/reentrancy.md#mode-trigger) (pointer copy), [pointer.md](../../../specs/spec-first-split-flow/pointer.md).

Extend `ArcanumSplitIssueSpecFlowDraft`:

- **`stamp <FILE>`** (new): requires `mode` `pointer_copy` or `spec_driven` and a hub. It reuses `_draftPath` and `_stamp`, so the pointer is copied verbatim at the canonical spot, idempotently, and a different pointer is refused. Prints `STAMPED=<repo-relative file>`.
- **`type`:** `_requireHub` also accepts `spec_driven`. The type check goes through the new `typeProblem` rule, so a refusal exits 2 with the recursion-guard message.
- **`edge <blocked> <blocker>`** (new): both are drafts of this issue (`_draftPath`) with a recorded type. Calls `SplitManifest.addEdge` and prints `EDGE=<blocked>:<blocker>`.
- **`check`:** for spec-driven, run `validateSetShape`. Then check that every coverage `title` equals the H1 title of some draft, and that the coverage has no gaps (the same rule as `spec-coverage check`; share the helper). Print the first failure as `STATUS=invalid` and `REASON=`.
- **`suggest-hub` and `hub`** are unchanged, and refuse `spec_driven` (the hub comes from the pointer).
- Update the `USAGE` string.

Specs: extend `ArcanumSplitIssueSpecFlowDraft_spec.js` with:
- stamp in `pointer_copy`, and in `none` without a mode (refused);
- the type refusal for `generation`, `enhancement`, `implementation_split` and `fold` in spec-driven;
- edge, including a cycle;
- check, for a title mismatch and for a gap.

The existing Flow A/B cases must pass unchanged.

## Files to Change
- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js` — the new subcommands and spec-driven branches.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft_spec.js` — the new cases.
