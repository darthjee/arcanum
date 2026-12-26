# Issue: Issue phase query: phase precedence, open-PR detection and failures (enhancement)

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description

The autonomous `auto-fix-all` pipeline needs a single query for an issue's current phase (#1032), instead of scattered label checks. #1056 is the epic for that code-only Issue entity; it lists what #1032 needs.

This issue refines the spec for #1056. The spec hub is the path in this issue's `**Spec hub:**` pointer. Read the hub first; it is the source of truth.

Blocked by the generation sub-issue of #1056.

## Problem

The hub leaves four points open: the PR lookup method, the same-repository check, what a pull request number does, and the error messages. Checking it against `core/lib` also showed gaps where the query could guess a phase instead of rejecting.

## Expected Behavior

- The named parts are refined and consistent with the rest of the hub.
- The `## Fold map` still covers every part and section.
- The hub has no open point left.
- The hub's `Status`, and its row in `docs/agents/specs.md`, are `Ready`.

## Solution

- Refine the parts named below, in place, in the hub's directory:
  - The phase precedence rules, including every pipeline label that is not in the #1056 table.
  - Open-PR detection for an issue id, without relying on the current branch.
  - What a caller gets when the query fails or the phase cannot be determined.
- Keep the hub's `## Fold map` in step with the changes: every part or section keeps a destination, or `drop`.
- This is the enhancement that closes last, so set the hub's `Status` to `Ready`.

### Decisions

These settle the hub's four open points and the gaps found while checking the hub against `core/lib`. Apply them to the parts.

#### Interface (`interface.md`)

- The id is bound at construction, next to the repo context (`new Issue({ id, context, githubClient, issueClient })`, both clients optional and injectable). `phase()` takes no argument.
- A valid id is a positive integer, given as a number or a digit string (`/^[1-9]\d*$/`). Anything else (`0`, `-1`, `1.5`, `007`, `#12`, empty) makes `phase()` reject before any request. The constructor does not throw.

#### Phase precedence (`phase-mapping.md`)

- Order, first match wins: open PR, `Ready`, `Refined`, `Created`, otherwise `enhance`. The precedence itself is unchanged.
- The rule for ignored labels is: every label except `Ready`, `Refined` and `Created` is ignored, whether or not it is listed. The list is illustrative. Add `auto-shipit` and `Automated` to it.
- A transient or status label never lowers or raises the phase. For example, `Created` with `Enhancing` (an interrupted re-enhancement) is `discuss`, and `Refined` with `Needs Input` is `plan`.
- The stage label names come from `TAG_TO_LABEL` in `core/lib/utils/issue/Tags.js`, not from new string literals.

#### Open-PR detection (`open-pr-detection.md`)

- New method: `findOpenPr(branch)` on `GitHubPullRequestClient`, delegated by `GitHubClient`. It resolves to the raw pull object, or `null` when there is none, and rejects when the request fails. `Issue` passes `issue-<id>`.
- Request: `GET /repos/<repo>/pulls?head=<owner>:<branch>&state=open`.
- Each returned PR is checked, not only the first one. It counts when `head.ref` equals the branch and `head.repo.id` equals `base.repo.id`. Ids are compared rather than names, so a renamed repository or a different letter case in the remote does not hide the PR.
- A deleted head repository (`head.repo` is `null`) does not count.
- The base branch plays no part.
- A response that is not an array is a failed request. `requestArray` must not be used here, as it turns a malformed body into "no open PR".

#### Failures (`interface.md`)

- A pull request number is not an issue: when the fetched object has a `pull_request` field, `phase()` rejects.
- An issue response without a `labels` array rejects. It is not read as "no labels", which would guess `enhance` (`IssueTagger#fetchLabels` does that, so it is not reused as is; use `IssueClient#getIssue`).
- A transferred issue (GitHub redirects to another repository) rejects: the returned `number` must equal the id, and `repository_url` must end in the resolved repository, ignoring case. A renamed repository with a stale remote also rejects here, which is accepted: it fails loudly instead of guessing.
- These checks apply only when there is no open PR. An open PR on `issue-<id>` returns `monitor` without fetching the issue, so it does not verify that the issue exists. This is accepted to keep the lookup order.

#### Error messages (`interface.md`)

`phase()` rejects with a plain `Error`. There are no error subclasses, as the caller treats every failure alike.

| Failure | Message |
| --- | --- |
| Invalid id | `Error: invalid issue id '<id>'` |
| Repository or token resolution | the context's own error, unchanged |
| PR lookup | `Error: could not look up the open pull request for #<id> on <repo>` |
| Issue does not exist, label fetch fails, or no `labels` array | `Error: could not fetch issue #<id> from <repo>` (the existing `getIssue` message) |
| Id is a pull request | `Error: #<id> is a pull request, not an issue` |
| Transferred issue | `Error: issue #<id> is not in <repo>` |

#### Testing (`interface.md`)

Add to the hub's list: each invalid id form with no request made, a PR number, a missing `labels` array, a transferred issue, a fork PR, a deleted head repository, a matching PR that is not first in the response, and a non-array PR response. `findOpenPr` gets its own client specs.

#### Hub

- `## Open points` stays, saying there are none, so the Fold map row for it still holds.
- `## Fold map` needs no change: no part or section is added or removed.
- This is the only enhancement of #1056, so set `Status` to `Ready`, in the hub and in the Status column of its row in `docs/agents/specs.md`.

#### Scope and compatibility

- This issue changes documentation only. The code is written by the implementation issues from #1059.
- No migration, no script-driven interaction, no new root folder. `architect` edits the spec.

## Benefits

The implementation-split (#1059) starts from a spec with no open point.
