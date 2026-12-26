# Issue: Issue phase query: add the findOpenPr lookup

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description

This issue implements part of the spec for #1059. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [open-pr-detection.md#no-open-pr-versus-a-failed-request](docs/agents/specs/issue-phase-query/open-pr-detection.md#no-open-pr-versus-a-failed-request), [open-pr-detection.md#request-and-same-repository-check](docs/agents/specs/issue-phase-query/open-pr-detection.md#request-and-same-repository-check)

Owner: `node`.

Dependencies: none. #1065 (the `Issue` entity and `phase()`) is blocked by this issue.

## Problem
The autonomous `auto-fix-all` pipeline needs a single query for an issue's current phase (#1032). #1056 is the epic for that code-only `Issue` entity. The query must tell "no open PR" apart from "the request failed", and `getPr(branch)` throws on both.

## Expected Behavior
- An open or draft PR whose head is the branch of the same repository is returned, even when it is not first in the response.
- A fork PR, or one with a deleted head repository, resolves to `null`.
- A failed request or a non-array response rejects.
- `getPr` and its callers behave as before.

## Solution
- Add `findOpenPr(branch)` to `GitHubPullRequestClient`, delegated by `GitHubClient`. It resolves to the raw pull object or `null`, and rejects when the request fails or the response is not an array.
- Apply the same-repository check to every returned PR.
- Leave `getPr` unchanged.
- Add client specs in `core/spec`.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

### Scope

- In scope: `findOpenPr(branch)` on `GitHubPullRequestClient`, its delegation on `GitHubClient` (including the method list in that class doc comment), and their specs.
- Out of scope: the `Issue` entity and `phase()`, label reading and phase mapping, any caller of `findOpenPr`, and docs under `docs/agents/` (the spec is folded by #1060).

### Alternatives considered

- Reusing `getPr`: rejected, as it throws both for "no PR" and for a failed request, and looks across every state.
- Changing `getPr` to return `null`: rejected, as it would affect its current callers.
- Using `requestArray` / `repoRequestArray`: rejected, as they turn a malformed body into `[]`. Use `requestJson` and check `Array.isArray`.

### Behaviour details

- The path encodes `owner` and `branch` as `getPr` does, with `state=open`.
- The result is the first returned PR that passes the same-repository check, in response order; an empty or fully filtered array resolves to `null`.
- A failed request (rejected fetch, non-ok response, unparseable JSON) and a non-array body reject with the same error: `Error: could not look up the open pull request for branch <branch> on <repo>`.
- That message is the client's own, as the method is branch-generic. The `for #<id>` message in [interface.md#error-messages](docs/agents/specs/issue-phase-query/interface.md#error-messages) belongs to `phase()`: #1065 maps the lookup rejection to it.
- Repo-resolution failures propagate unmapped, as in the other methods.

### Edge cases

- Malformed entries (no `head`, `head.repo` or `base.repo`, or a `null` entry) do not count and do not throw.
- A missing id on both sides must not compare as equal: `head.repo.id` has to be defined to match.
- No pagination: the `head` filter limits the response to PRs from that owner and branch, which fits in the first page.
- The base branch and the draft flag are not checked.

### Backward compatibility and migration

- Additive only: `getPr` and its callers are unchanged. No config or file shape changes, so no migration.

### Security and performance

- The same-repository check stops a fork PR from being taken as the issue's PR.
- One request per lookup, with no caching.

### Testing strategy

- Client specs for: an open PR, a draft PR, a match that is not first, a fork PR, a deleted head repository, another `head.ref`, malformed entries, an empty array, a non-ok response, a rejected fetch, unparseable JSON, a non-array body, and the requested path.
- A spec for the `GitHubClient` delegation. Existing `getPr` specs stay as they are.

### Not applicable

- No script-driven interaction and no new root-level folder.

## Benefits
- The phase query can tell "no open PR" apart from a failed request.
- A fork cannot force the `monitor` phase.
- Current `getPr` callers are not affected.
