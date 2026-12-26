# Issue phase query: open-PR detection

## Which PR counts

A PR is the issue's PR when both are true:

- It is open.
- Its head is the branch `issue-<id>` of the same repository.

The current branch of the local checkout plays no part, and neither does the base branch of the PR.

| PR | Counts |
| --- | --- |
| Open, head `issue-<id>` of the same repository | yes |
| Draft, head `issue-<id>` of the same repository | yes |
| Open, from a fork | no |
| Open, from another branch, only mentioning or closing the issue | no |
| Merged or closed | no |

The `PR` label plays no part either (see [Phase mapping](phase-mapping.md#ignored-labels)).

## Lookup order

1. The PR is looked up first.
2. An open PR returns `monitor` without reading the labels.
3. Otherwise the labels are read and mapped to a phase.

## No open PR versus a failed request

The lookup must tell "no open PR" apart from "the request failed". The existing `getPr(branch)` throws on both, so it cannot be reused as is.

- The open-PR lookup is a new method, `findOpenPr(branch)`, on `GitHubPullRequestClient`, delegated by `GitHubClient`. `Issue` passes `issue-<id>`.
- It resolves to the raw pull object, or `null` when there is no open PR.
- It rejects when the request fails, and `phase()` rejects with it. It never falls back to the labels.
- A response that is not an array is a failed request. `requestArray` must not be used here, as it turns a malformed body into "no open PR".
- `getPr` stays unchanged, so its current callers are not affected.

## Request and same-repository check

The request is `GET /repos/<repo>/pulls?head=<owner>:<branch>&state=open`.

Each returned PR is checked, not only the first one. It counts when:

- `head.ref` equals the branch, and
- `head.repo.id` equals `base.repo.id`. Ids are compared rather than names, so a renamed repository or a different letter case in the remote does not hide the PR.

A deleted head repository (`head.repo` is `null`) does not count.

## Security

Restricting the PR to the same repository stops a fork from forcing `monitor`.
