# Node Plan: Spec-first split flow: split reentrancy (spec-driven implementation split)

Main plan: [plan.md](plan.md)

Spec: [Spec-first split flow](../../specs/spec-first-split-flow/specs.md)
The spec wins on technical detail; the issue on scope.

## Shared contracts

You produce every native behaviour in [plan.md](plan.md#shared-contracts):
- the manifest fields (`mode`, `coverage`, `edges`);
- the two new commands, `arcanum-split-issue-spec-split-mode` and `arcanum-split-issue-spec-coverage`, with their exact `KEY=value` outputs and exit codes;
- the `spec-flow-draft` additions (`stamp`, `edge`, the spec-driven `type`/`check`);
- the `spec-flow-link` spec-driven output.

The scripter writes the shims against those command names. The skill-writer relies on the outputs as written.

## Steps

- [01 — Hub metadata parser and IssueClient#getParent](node/01-hub-metadata-and-parent.md)
- [02 — Split manifest: mode, coverage, edges](node/02-split-manifest.md)
- [03 — spec-split-mode command](node/03-spec-split-mode.md)
- [04 — spec-coverage command](node/04-spec-coverage.md)
- [05 — spec-flow-draft spec-driven branch](node/05-spec-flow-draft.md)
- [06 — spec-flow-link spec-driven branch](node/06-spec-flow-link.md)
- [07 — Register commands and routing specs](node/07-register-and-routing.md)

## CI Checks
- `core`: `yarn test` (CI job: `test`)
- `core`: `yarn lint` (CI job: `checks`)

## Notes
- `SpecHubMetadata.js` is shared with #968 (`spec_fold_check`). If #968 merged first and already added an equivalent parser, reuse it instead of adding a second one.
- `FlowCGolden_spec.js` and `core/spec/support/fixtures/arcanum-split-issue/flow-c-golden.json` must pass unchanged. That is spec acceptance #1.
- Every `#N` taken from the hub (`**Folded by:**`) is validated as a bare number and checked through the API before use. Nothing from issue bodies ends up in a command line except validated numbers and the resolved `owner/repo`.
