# spec-flow-link command and the Flow A/B tests

Implement `arcanum-split-issue-spec-flow-link <repo> <id> <draft_file>:<new_id>...`, as specified in [plan.md](../plan.md#shared-contracts). #965 and #966 are merged; #966 gave only the read, so this step also adds the edge write.

- **No manifest, or flow `none`:** make no `gh` call at all, delete the manifest if it exists, print `FLOW=none` and `STATUS=skipped`.
- **Flow A or Flow B:**
  - Map each `<draft_file>` to its type through the manifest. A pair whose draft has no recorded type is an error: exit `1`, nothing applied.
  - Add each sub-issue's type label with one `SpecTypeLabelApplier` instance (#965), so the repo's label list is fetched once. A label that is already present counts as success.
  - Build the edge list from `ordering.md` "Edges per flow", using the shared ordering definition from `SplitManifest`.
  - For each blocked issue, read its current blockers with `IssueClient#getBlockedBy` (#966) and call the new `IssueClient#addBlockedBy` only for the missing ones. An edge that already exists counts as success.
  - When everything succeeds, delete the manifest and print `FLOW=`, `STATUS=ok`, `LABELED=<n>` and `LINKED=<n>`.
  - On the first failure, print `STATUS=failed` and `ERROR=`, keep the manifest and exit `1`.

Tests under `fakeGhBin`:

- **Flow A (spec #2):** drafts typed `generation`, `enhancement`×2, `implementation_split` and `fold`. Push them through the existing `push-sub-issues` command, then run `spec-flow-link` with the `CREATED` pairs. Assert:
  - the identical pointer at the canonical spot of every pushed body (line 1, since the H1 is dropped);
  - the type labels, in order;
  - exactly the Flow A edges as recorded REST calls, no more and no less.
- **Flow B:** the same, with implementation×2 and the Flow B edges.
- **Idempotent re-run:** `fakeGhBin` reports one existing label and one existing dependency, and the run still succeeds.
- **Partial failure:** a failure keeps the manifest, and a re-run completes.
- **Flow `none`:** zero `gh` calls, zero REST calls and the manifest deleted.

`IssueClient#addBlockedBy` (contract in [plan.md](../plan.md#contracts-consumed-from-merged-issues)) gets its own unit cases: the blocker id lookup, the `POST` body `{ issue_id }`, a `422` for an existing dependency counting as success, and the error message on any other failure. Stub the REST calls the way the `getBlockedBy` cases do (`fakeGithubApiFetchPreload` at the bin level).

## Files to Change

- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js` — new command.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink_spec.js` — new spec, covering the Flow A and Flow B end-to-end cases.
- `core/lib/utils/github/IssueClient.js` — new `addBlockedBy` method.
- `core/spec/lib/utils/github/IssueClient_spec.js` — cases for `addBlockedBy`.
