# Hub metadata parser and IssueClient#getParent

Relies on: [reentrancy.md#coverage](../../../specs/spec-first-split-flow/reentrancy.md#coverage), [reentrancy.md#inputs](../../../specs/spec-first-split-flow/reentrancy.md#inputs), and the hub contract in `docs/agents/specs.md` ("Fold map", "Status").

Add `core/lib/utils/spec-hub/SpecHubMetadata.js`. It is a pure parser over hub text. It never reads files itself: callers pass the text of the `hub` the resolver returned.

- `parse(text)` returns `{ status, foldedBy, foldMap }`:
  - `status` is the value of the `- **Status:** <value>` bullet, or `null`.
  - `foldedBy` is the raw value of `- **Folded by:** <value>`, or `null`. Validation (a bare `#N`) is a separate `foldIssueNumber(foldedBy)` that returns the number string or `null`.
  - `foldMap` is one `{ unit, destination, drop }` per data row of the first table under `## Fold map`. `unit` is the trimmed first cell. `drop` is true when the destination cell starts with `` `drop` ``. Ignore fenced code blocks, the same way `SpecResolver` does.
- `sectionBody(text, headingPrefix)` returns the body of the first `##` section whose heading starts with `headingPrefix`, up to the next `#`/`##` heading, or `null`. `spec-split-mode hint` uses it for `Implementation breakdown`.

Add `IssueClient#getParent(id)`, which calls `GET /repos/{repo}/issues/{id}/parent`. It returns the parent issue object, or `null` on 404 (no parent), and throws on any other failure, following the existing `getIssue` pattern.

Specs:
- `SpecHubMetadata_spec.js`, using this spec's real hub and edge cases: no fold map, a fenced table, `drop` with a trailing note, missing Status or Folded by, and `Folded by` values that are not bare numbers (`#12 (x)`, `12`, `#abc`).
- `IssueClient_spec.js`: getParent for 200, 404 and 500.

## Files to Change
- `core/lib/utils/spec-hub/SpecHubMetadata.js` — new parser.
- `core/lib/utils/github/IssueClient.js` — add `getParent`.
- `core/spec/lib/utils/spec-hub/SpecHubMetadata_spec.js` — new.
- `core/spec/lib/utils/github/IssueClient_spec.js` — getParent cases.
