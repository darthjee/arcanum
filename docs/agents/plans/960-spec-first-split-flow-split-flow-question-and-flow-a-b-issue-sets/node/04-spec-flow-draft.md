# spec-flow-draft command

Implement `arcanum-split-issue-spec-flow-draft` with the `suggest-hub`, `hub`, `type` and `check` subcommands, exactly as specified in [plan.md](../plan.md#shared-contracts).

- `suggest-hub "<title>"`: kebab-case the title. Lowercase it, turn every run of non-`[a-z0-9]` characters into `-`, and trim the `-` at both ends. Print `HUB=docs/agents/specs/<topic>/specs.md`. An empty topic exits `2`.
- `hub <path>`: validate with `SpecHubPointer`, using the same allowlist and hub-shape rules as the parser (#958). A rejected path prints `ERROR=<reason>`, exits `2` and is never written. It requires a recorded flow of Flow A or Flow B.
- `type <draft_file> <type>`:
  - Resolve `<draft_file>` inside `<repo>/docs/agents/issues/` and refuse any path that escapes it. It must match `<id>_NN_*`.
  - Check the type against the flow, then record it.
  - Stamp the pointer with `SpecHubPointer.insert(body, SpecHubPointer.format(hub))`. With the draft's `# <title>` H1, the pointer lands on the first non-blank line after the H1.
  - Idempotent when the same pointer is already present. A different pointer exits `2`.
- `check`:
  - List the `<id>_[0-9][0-9]*_*` drafts in the same sorted order `ArcanumSplitIssuePushSubIssues` uses.
  - Validate them against the manifest's types and the ordering rule `SplitManifest` exports.
  - Report the first violation as `REASON=`. Use a dedicated reason for a Flow B set with zero implementation issues, suggesting Flow A.

Spec:

- the `suggest-hub` examples;
- `hub` accepting both hub shapes and rejecting `..`, an absolute path, a non-hub part and a non-canonical path;
- `type` stamping, idempotence and a conflicting pointer;
- a type that is wrong for the flow;
- `check` passing and failing for Flow A and Flow B: an untyped draft, the wrong order, Flow B with no implementation issue, and Flow A with two `implementation_split` issues;
- `check` returning ok for flow `none`.

## Files to Change

- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js` — new command.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft_spec.js` — new spec.
