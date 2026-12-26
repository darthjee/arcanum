# Issue: Issue phase query: add the Issue entity and phase()

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description

Add the code-only `Issue` entity with its one public method, `phase()`, which returns an issue's current phase (`enhance`, `discuss`, `plan`, `implement` or `monitor`). #1056 is the epic for the entity, and this is one of the implementation issues split out by #1059.

The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [interface.md](docs/agents/specs/issue-phase-query/interface.md), [phase-mapping.md](docs/agents/specs/issue-phase-query/phase-mapping.md), [open-pr-detection.md#lookup-order](docs/agents/specs/issue-phase-query/open-pr-detection.md#lookup-order)

Owner: `node`.

## Problem

The autonomous `auto-fix-all` pipeline needs a single query for an issue's current phase (#1032), instead of scattered label checks. `findOpenPr` exists (#1064), but nothing answers the phase yet.

## Expected Behavior

- `phase()` resolves every row of the label-to-phase table and applies the stage precedence.
- It rejects, never guesses, on each failure in the spec, with the spec's messages.
- The specs cover the cases listed under Testing in `interface.md`.

## Solution

### Scope

- In scope: `core/lib/services/Issue.js` and its specs in `core/spec/lib/services/`.
- Out of scope: any command, shim or caller (#1032), changes to `findOpenPr`, `getPr` or `IssueClient`, any label change, and docs under `docs/agents/` (the spec is folded by #1060).

### Construction

- `new Issue({ id, context, githubClient, issueClient })`. `githubClient` defaults to `new GitHubClient({ context })` and `issueClient` to `new IssueClient({ context })`. The constructor does not throw.

### Order of `phase()`

1. Validate the id. Only a number or a string matching `/^[1-9]\d*$/` is valid; other types (`['5']`, `null`, `undefined`) reject as invalid, before any request.
2. Resolve the repository (`context.resolveWithRef()`) and the token (`context.getToken()`), outside any `catch`, so their errors stay unchanged.
3. Call `findOpenPr('issue-<id>')`. A pull object returns `monitor`. A rejection becomes `could not look up the open pull request for #<id> on <repo>`.
4. Fetch the issue with `IssueClient#getIssue`. Its rejection propagates unchanged.
5. Check the fetched issue, in this order:
   - Not an object, or no `labels` array: `could not fetch issue #<id> from <repo>`.
   - `number` is not `Number(id)`, or `repository_url` is missing or does not end in `/repos/<repo>` (ignoring case): `issue #<id> is not in <repo>`.
   - A `pull_request` field: `#<id> is a pull request, not an issue`.
6. Map the labels: `Ready`, then `Refined`, then `Created`, otherwise `enhance`. Names come from `TAG_TO_LABEL`, are matched ignoring case on the whole name, and a label entry without a string `name` is ignored.

All messages carry the `Error: ` prefix, as in the spec's table. `<repo>` is the `repo` field, not `repoRef`.

### Alternatives considered

- Reusing `IssueTagger#fetchLabels` or `#hasLabel`: rejected, as a missing `labels` array becomes "no labels".
- Exporting phase constants: not needed until a consumer asks. The ordered stage table stays private to the module.
- Caching the phase or the resolved repository on the instance: rejected. Each call resolves again.

### Testing

- Fake clients and a fake context for the mapping, the failures and the invalid ids.
- A real `GitHubClient` with a fake `fetchFn` for the PR cases the client filters: fork, deleted head repository, matching PR not first, non-array response, draft, and the `state=open` request that excludes closed or merged PRs.
- Split the specs into more than one file if a single one gets too long.

### Compatibility, performance and security

- Additive only: nothing calls the class yet. No migration.
- At most two REST calls per query, with no caching. Token and repository resolution are local.
- A PR opened between the two requests is not seen until the next call. This is accepted.
- A fork PR cannot force `monitor`, and only collaborators can set stage labels.
- No script-driven interaction and no new root-level folder.

### Dependencies

Blocked by #1064 (done).

### Spec links

The PR description names the `**Implements:**` sections above.

## Benefits

#1032 gets one place to ask where an issue stands, so already agreed issue bodies are not rewritten.
