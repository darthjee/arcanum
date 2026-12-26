# Node Plan: Issue phase query: add the findOpenPr lookup

Main plan: [plan.md](plan.md)

## Overview
Add `findOpenPr(branch)` in `core/lib/utils/github`, additive only, with specs.

## Context
`getPr` throws both for "no PR" and for a failed request, so the phase query (#1065) cannot use it.

Spec: [Spec: Issue phase query](docs/agents/specs/issue-phase-query/specs.md)
Spec revision: `sha256:00c0c7c42968d8062af6245708dec0485db78762e8144c90e01f64f8dfafa3dd`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Client method
Add `async findOpenPr(branch)` to `GitHubPullRequestClient`:

- Resolve `repo` with `this._transport.repo()`; let resolution errors propagate unmapped.
- `GET /repos/<repo>/pulls?head=<owner>:<branch>&state=open`, encoding `owner` and `branch` as `getPr` does.
- Use `requestJson`, not `requestArray` / `repoRequestArray`. A non-array body throws the same error as a failed request: `Error: could not look up the open pull request for branch <branch> on <repo>`.
- Return the first entry, in response order, where `head.ref === branch`, `head.repo.id` is defined and equals `base.repo.id`; otherwise `null`. A `null` or partial entry is skipped without throwing.
- Document it in JSDoc. Leave `getPr` unchanged.

Add a `describe('#findOpenPr')` block covering: the requested path and auth header, an open PR, a draft PR, a match that is not first, a fork PR, a deleted head repository (`head.repo: null`), another `head.ref`, malformed entries (including missing ids on both sides), an empty array, a non-ok response, a rejected fetch, unparseable JSON and a non-array body.

Relies on: [open-pr-detection.md](../../specs/issue-phase-query/open-pr-detection.md#no-open-pr-versus-a-failed-request), [its request and same-repository check](../../specs/issue-phase-query/open-pr-detection.md#request-and-same-repository-check)

### Step 2 — Facade delegation
Add `GitHubClient#findOpenPr(branch)` delegating to the pull request client, add it to the method list in the class doc comment, and add `[GitHubPullRequestClient, 'findOpenPr', ['issue-5']]` to the `delegations` table of its spec.

Relies on: [open-pr-detection.md](../../specs/issue-phase-query/open-pr-detection.md#no-open-pr-versus-a-failed-request)

## Files to Change
- `core/lib/utils/github/GitHubPullRequestClient.js` — new `findOpenPr`.
- `core/lib/utils/github/GitHubClient.js` — delegation and class doc comment.
- `core/spec/lib/utils/github/GitHubPullRequestClientQueries_spec.js` — `findOpenPr` specs (move them to their own spec file if lint limits require it).
- `core/spec/lib/utils/github/GitHubClient_spec.js` — delegation row.

## CI Checks
- `core`: `make core-test` (CI job: the `core` test job)
- `core`: `make core-lint` (CI job: `checks`)

## Notes
- The `for #<id>` message of the spec's interface part belongs to `phase()`; #1065 maps this method's rejection to it.
- No docs change here: the spec is folded by #1060. No migration.
