# Node Plan: Issue phase query: add the Issue entity and phase()

Main plan: [plan.md](plan.md)

## Overview
Add `Issue#phase()`, returning `enhance`, `discuss`, `plan`, `implement` or `monitor`, and rejecting whenever the phase cannot be determined.

## Context
#1032 needs one query for an issue's phase. `GitHubClient#findOpenPr(branch)` (#1064) and `IssueClient#getIssue(id)` already exist and are not changed. The issue's `## Solution` section records the implementation decisions.

Spec: [Spec: Issue phase query](docs/agents/specs/issue-phase-query/specs.md)
Spec revision: `sha256:00c0c7c42968d8062af6245708dec0485db78762e8144c90e01f64f8dfafa3dd`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Add the `Issue` class
`core/lib/services/Issue.js`, default export, with JSDoc on the public surface.

- `new Issue({ id, context, githubClient = new GitHubClient({ context }), issueClient = new IssueClient({ context }) })`. The constructor does not throw.
- The class doc comment says it is unrelated to `IssueStateService` / `commands/shared/IssueState.js` and never touches `.claude/state`.
- `phase()`, in order:
  1. Validate: `id` is a number or a string, and `String(id)` matches `/^[1-9]\d*$/`. Otherwise `Error: invalid issue id '<id>'`, before any call on the context or clients.
  2. `const { repo } = await context.resolveWithRef()`, then `await context.getToken()`, outside any `catch`.
  3. `githubClient.findOpenPr(`issue-${id}`)`. A rejection becomes `Error: could not look up the open pull request for #<id> on <repo>`. A non-null result returns `monitor`.
  4. `issueClient.getIssue(id)`; let its rejection propagate.
  5. Check, in order: not an object or `labels` not an array → `Error: could not fetch issue #<id> from <repo>`; `number !== Number(id)` or `repository_url` not a string ending (ignoring case) in `/repos/<repo>` → `Error: issue #<id> is not in <repo>`; `pull_request` present → `Error: #<id> is a pull request, not an issue`.
  6. Map labels through a private ordered table: `TAG_TO_LABEL.ready` → `implement`, `TAG_TO_LABEL.refined` → `plan`, `TAG_TO_LABEL.created` → `discuss`, else `enhance`. Compare whole names ignoring case; skip entries without a string `name`.
- No caching, no retries, no `.claude/state` access.

Relies on: [interface.md](docs/agents/specs/issue-phase-query/interface.md), [phase-mapping.md](docs/agents/specs/issue-phase-query/phase-mapping.md), [open-pr-detection.md#lookup-order](docs/agents/specs/issue-phase-query/open-pr-detection.md#lookup-order)

### Step 2 — Add the specs
`core/spec/lib/services/Issue_spec.js`, split into more files if it gets too long. No real network calls.

- Fake context (`resolveWithRef`, `getToken`) and fake clients: every table row, several stage labels, ignored labels (including `PR` and `Ready for Work`), label case, nameless label entries, an open PR over each stage (with `getIssue` not called), each failure with its exact message (context errors unchanged), each invalid id form with no call made, both valid id types, a pull request number, a missing `labels` array, a non-object body, a transferred issue (other number, other repository, `xowner/name` suffix, missing `repository_url`) and a repository match in another letter case.
- A real `GitHubClient` with a fake `fetchFn` (see `core/spec/support/factories/githubClient.js`, `newGitHubClient`): draft PR, fork PR, deleted head repository, matching PR not first, non-array response, and a closed or merged PR (the request carries `state=open` and an empty response falls back to the labels).

Relies on: [interface.md#testing](docs/agents/specs/issue-phase-query/interface.md#testing)

## Files to Change
- `core/lib/services/Issue.js` — new: the `Issue` entity.
- `core/spec/lib/services/Issue_spec.js` — new: its specs.

## CI Checks
- `core`: `make core-test` (CI job: `test`)
- `core`: `make core-lint` (CI job: `checks`)

## Notes
- No docs under `docs/agents/` in this issue: #1060 folds the spec, even though `node` normally owns the docs for `core/` parts.
- No command, shim, `migration-status.json` entry or parity test: there is no entrypoint yet (#1032).
- The PR description names the `**Implements:**` sections listed in the issue.
