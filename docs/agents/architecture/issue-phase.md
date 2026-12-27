# Issue Phase Query

The issue phase query answers, for one issue id, which step the issue is to be continued from. It exists so that a re-queued or partly processed issue has its phase read from one place, not from scattered label checks. GitHub labels and pull requests are the source of truth: the query only reads them, and the phase is never stored or cached.

## The entity

The query is the `Issue` class in `core/lib/services/Issue.js`.

- It is bound to an issue id and a repo context at construction: `new Issue({ id, context, githubClient, issueClient })`. Both GitHub clients (`githubClient` for the open-PR lookup, `issueClient` for the issue) are optional and injectable.
- It has one public method, `phase()`, which takes no argument.
- Only the phase is exposed. The entity has no other state.
- No command and no shim exposes it: it is used from code.

It is unrelated to `IssueStateService` and `core/lib/commands/shared/IssueState.js`, which read and write the local `.claude/state/issue-<id>.json` cache. `Issue` never reads or writes that file, and it is not called "issue state", so the two are not confused.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Valid ids

- A valid id is a positive integer, given as a number or a digit string (`/^[1-9]\d*$/`).
- Anything else (`0`, `-1`, `1.5`, `007`, `#12`, empty, or a value that is neither a number nor a string) makes `phase()` reject before any request.
- The constructor does not throw.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Phases

`phase()` resolves to exactly one of the names below, or rejects.

| Phase | Meaning |
| --- | --- |
| `enhance` | The issue is not yet enhanced. |
| `discuss` | The issue is enhanced. |
| `plan` | The issue is discussed. |
| `implement` | The issue is planned. |
| `monitor` | The issue has an open PR. |

- There is no `done` or `unknown` phase.
- A closed issue does not change the result, and neither does a merged or closed PR. A caller that must skip such issues checks for them itself.

How the name is chosen is described in [Label-to-phase mapping](#label-to-phase-mapping) and [Open-PR detection](#open-pr-detection).

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Label-to-phase mapping

| Issue state | Phase (step to start at) |
| --- | --- |
| Not yet enhanced (no stage label, `Idea`, `Writting`, `Enhancing`) | `enhance` |
| Enhanced (`Created`) | `discuss` |
| Discussed (`Refined`) | `plan` |
| Planned (`Ready`) | `implement` |
| Open PR | `monitor` |

The order, first match wins, is: open PR, `Ready`, `Refined`, `Created`, otherwise `enhance`.

- An open PR wins over every label.
- The stage labels, furthest first, are `Ready`, `Refined` and `Created`. Their names come from `TAG_TO_LABEL` in `core/lib/utils/issue/Tags.js` (see [Issue Tags](issue-tags.md)).
- When an issue carries several stage labels, the furthest stage wins: `Created` added again on a `Ready` issue still means `Ready`.
- With none of them the phase is `enhance`, so `Idea`, `Writting` and `Enhancing` need no rule of their own.
- A transient or status label never lowers or raises the phase. `Created` with `Enhancing` (an interrupted re-enhancement) is `discuss`, and `Refined` with `Needs Input` is `plan`.
- Label names are matched ignoring case, on the whole name: `ready` matches `Ready`, and `Ready for Work` does not.

Only collaborators can set stage labels, so an outside user cannot move an issue to a later phase through them.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Ignored labels

Every label except `Ready`, `Refined` and `Created` is ignored, whether or not it is listed here. The list is illustrative:

- `Ready for Work`, `Enqueued`, `Needs Input`, `Fetched`, `Working`, `Planning`
- `Split`, `Epic`, `Spawned`, `Question`, `shipit`, `auto-shipit`, `Automated`
- `PR`
- The spec type labels

They describe queueing, progress or issue kind, not the stage reached. `PR` in particular is not evidence of an open PR, since it can outlive the PR.

Epics are not special to the query. Callers skip them before asking.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Open-PR detection

A PR is the issue's PR when it is open and its head is the branch `issue-<id>` of the same repository. The current branch of the local checkout plays no part, and neither does the base branch of the PR.

| PR | Counts |
| --- | --- |
| Open, head `issue-<id>` of the same repository | yes |
| Draft, head `issue-<id>` of the same repository | yes |
| Open, from a fork | no |
| Open, from another branch, only mentioning or closing the issue | no |
| Merged or closed | no |

The lookup order is:

1. The PR is looked up first.
2. An open PR returns `monitor` without fetching the issue or reading its labels.
3. Otherwise the issue is fetched and its labels are mapped to a phase.

The lookup is `findOpenPr(branch)` on `GitHubPullRequestClient`, delegated by `GitHubClient`; `Issue` passes `issue-<id>`. It tells "no open PR" apart from "the request failed", which `getPr` does not, as `getPr` throws on both.

- The request is `GET /repos/<repo>/pulls?head=<owner>:<branch>&state=open`.
- Each returned PR is checked, not only the first one. A PR counts when `head.ref` equals the branch and `head.repo.id` equals `base.repo.id`. Ids are compared rather than names, so a renamed repository or a different letter case in the remote does not hide the PR.
- A deleted head repository (`head.repo` is `null`) does not count, and neither does a malformed entry or one with a missing id.
- It resolves to the first matching raw pull object in response order, or `null` when there is none.
- It rejects when the request fails or the response is not an array, so a malformed body is never read as "no open PR". `phase()` then rejects too and never falls back to the labels.

Restricting the PR to the same repository stops a fork from forcing `monitor`.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Failure behaviour

The query never guesses a phase: it rejects when the phase cannot be determined. It rejects with a plain `Error`, with no error subclasses, as a caller treats every failure alike.

| Failure | Message |
| --- | --- |
| Invalid id (rejected before any request) | `Error: invalid issue id '<id>'` |
| Repository or token resolution fails | the context's own error, unchanged |
| PR lookup fails | `Error: could not look up the open pull request for #<id> on <repo>` |
| The issue does not exist, the label fetch fails, or the response has no `labels` array | `Error: could not fetch issue #<id> from <repo>` |
| The id is a pull request (the fetched object has a `pull_request` field) | `Error: #<id> is a pull request, not an issue` |
| The issue was transferred | `Error: issue #<id> is not in <repo>` |

- `findOpenPr` rejects with its own message, which names the branch; `phase()` replaces it with the PR lookup message above.
- A missing `labels` array is not read as "no labels", which would guess `enhance`. That is why the query reads the issue through `IssueClient#getIssue` and not through `IssueTagger#fetchLabels`.
- A transferred issue is one GitHub redirects to another repository: the returned `number` must equal the id, and `repository_url` must end in the resolved repository, ignoring case. A renamed repository with a stale remote also rejects here, so it fails loudly instead of guessing.
- The checks on the fetched issue apply only when there is no open PR. An open PR on `issue-<id>` returns `monitor` without verifying that the issue exists.
- There are no retries. The caller chooses the fallback.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.

## Performance

- At most two GitHub REST calls per query: the PR lookup, then the issue fetch when there is no open PR.
- No caching.

> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.
