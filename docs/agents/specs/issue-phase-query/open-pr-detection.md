# Issue phase query: open-PR detection

## Which PR counts

A PR is the issue's PR when both are true:

- It is open.
- Its head is the branch `issue-<id>` of the same repository.

The current branch of the local checkout plays no part.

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

- The open-PR lookup is a new client method.
- It returns nothing when there is no open PR.
- It rejects when the request fails, and `phase()` rejects with it. It never falls back to the labels.
- `getPr` stays unchanged, so its current callers are not affected.

## Security

Restricting the PR to the same repository stops a fork from forcing `monitor`.
