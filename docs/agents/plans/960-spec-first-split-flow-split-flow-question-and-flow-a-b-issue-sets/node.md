# Node Plan: Spec-first split flow: split flow question and Flow A/B issue sets

Main plan: [plan.md](plan.md)

## Shared contracts

You own the native side of every contract in [plan.md → Shared contracts](plan.md#shared-contracts):

- the split manifest (`docs/agents/issues/<id>.split.json`) and its lifecycle;
- `arcanum-split-issue-spec-flow-prompt`: prompt mode, `--recorded` and `--set`;
- `arcanum-split-issue-spec-flow-draft`: `suggest-hub`, `hub`, `type` and `check`;
- `arcanum-split-issue-spec-flow-link`: labels and edges, idempotent.

What you rely on:

- the shims and `migration-status.json` entries from `scripter`;
- `SpecTypeLabels` and `SpecTypeLabelApplier` from #965 (merged);
- `IssueClient#getBlockedBy` from #966 (merged). You add `IssueClient#addBlockedBy` yourself, because #966 shipped no write.

## Steps

- [01 — Capture the Flow C golden fixture](node/01-flow-c-golden-fixture.md)
- [02 — Split manifest class](node/02-split-manifest.md)
- [03 — spec-flow-prompt command](node/03-spec-flow-prompt.md)
- [04 — spec-flow-draft command](node/04-spec-flow-draft.md)
- [05 — spec-flow-link command and the Flow A/B tests](node/05-spec-flow-link.md)
- [06 — Register the commands and add the routing specs](node/06-register-and-routing.md)

## CI Checks

- `core`: `make core-check` (lint plus jasmine).

## Notes

- Step 01 must be its own first commit, made **before** any split code changes (`testing.md`, acceptance mapping #1).
- #965 and #966 are merged. Write step 05 against their real exports and do not stub label names.
- Reuse `SplitFlowConfig.js` (#959) for config resolution and its warnings. Do not re-implement them.
- Reuse `SpecHubPointer.js` (#958) for every pointer operation (`format`, `insert`, `parse`, hub-shape validation).
- Reuse the `OPTION=` equality check #962 already wrote: `core/spec/support/sharedExamples/noTtyOptionParity.js` (`registerNoTtyOptionParity`, `ttyChoices`, `fallbackOptions`). It was written to be reused by `spec_flow_prompt`. Extend its `LABEL_CHOICES` with the flow menu's labels, and do not create a second shared example.
