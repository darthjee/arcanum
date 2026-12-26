# Issue phase query: interface

## The entity

- Class `Issue`, in `core/lib/services/`.
- It is bound to an issue id and a repo context at construction: `new Issue({ id, context, githubClient, issueClient })`. Both GitHub clients are optional and injectable.
- It has one public method, `phase()`, which takes no argument.
- Only the phase is exposed. Other state is added when a consumer needs it.

It is unrelated to `IssueStateService` and `core/lib/commands/shared/IssueState.js`, which read and write the local `.claude/state/issue-<id>.json` cache. The new entity never reads or writes that file, and it is not called "issue state", so the two are not confused.

There is no command and no shim. Those belong to #1032.

## Valid ids

- A valid id is a positive integer, given as a number or a digit string (`/^[1-9]\d*$/`).
- Anything else (`0`, `-1`, `1.5`, `007`, `#12`, empty) makes `phase()` reject before any request.
- The constructor does not throw.

## Result of `phase()`

`phase()` resolves to exactly one of the names below, or rejects. They are the same words as the #1032 start steps, so no translation table is needed.

| Phase | Meaning |
| --- | --- |
| `enhance` | The issue is not yet enhanced. |
| `discuss` | The issue is enhanced. |
| `plan` | The issue is discussed. |
| `implement` | The issue is planned. |
| `monitor` | The issue has an open PR. |

- There is no `done` or `unknown` phase.
- A closed issue does not change the result, and neither does a merged or closed PR. #1032 covers those with its in-progress skip.

How the name is chosen is described in [Phase mapping](phase-mapping.md) and [Open-PR detection](open-pr-detection.md).

## Failure behaviour

The query never guesses a phase. It rejects when the phase cannot be determined:

- The id is not valid (see [Valid ids](#valid-ids)). This rejects before any request.
- Repository resolution fails.
- Token resolution fails.
- The PR lookup fails.
- The issue does not exist.
- The label fetch fails.
- The issue response has no `labels` array. It is not read as "no labels", which would guess `enhance`. `IssueTagger#fetchLabels` does that, so it is not reused as is; `IssueClient#getIssue` is used.
- The id is a pull request number: the fetched object has a `pull_request` field.
- The issue was transferred (GitHub redirects to another repository): the returned `number` must equal the id, and `repository_url` must end in the resolved repository, ignoring case. A renamed repository with a stale remote also rejects here, which is accepted: it fails loudly instead of guessing.

The checks on the fetched issue apply only when there is no open PR. An open PR on `issue-<id>` returns `monitor` without fetching the issue, so it does not verify that the issue exists. This is accepted to keep the [lookup order](open-pr-detection.md#lookup-order).

There are no retries. The caller chooses the fallback: #1032 starts at `enhance`.

## Error messages

`phase()` rejects with a plain `Error`. There are no error subclasses, as the caller treats every failure alike.

| Failure | Message |
| --- | --- |
| Invalid id | `Error: invalid issue id '<id>'` |
| Repository or token resolution | the context's own error, unchanged |
| PR lookup | `Error: could not look up the open pull request for #<id> on <repo>` |
| Issue does not exist, label fetch fails, or no `labels` array | `Error: could not fetch issue #<id> from <repo>` (the existing `getIssue` message) |
| Id is a pull request | `Error: #<id> is a pull request, not an issue` |
| Transferred issue | `Error: issue #<id> is not in <repo>` |

## Testing

Specs live in `core/spec`, with injected GitHub clients. They cover:

- Every row of the [label-to-phase table](phase-mapping.md#label-to-phase-table).
- Several stage labels at once.
- Ignored labels.
- Label case.
- An open PR over each stage.
- A draft PR.
- A closed or merged PR.
- Each failure above.
- Each invalid id form, with no request made.
- A pull request number.
- A missing `labels` array.
- A transferred issue.
- A fork PR.
- A deleted head repository.
- A matching PR that is not first in the response.
- A non-array PR response.

`findOpenPr` gets its own client specs.

## Performance

- At most two GitHub REST calls per query: the PR lookup, then the label fetch when there is no open PR.
- No caching.

## Alternatives considered

- Reusing `has-label` once per stage in skill markdown: rejected, as it is the scattered checking this work removes.
- A bash implementation: rejected, as new logic is native-only.
- Storing the phase in `.claude/state`: rejected, as labels and PRs are the source of truth and a cached copy would go stale.

## Compatibility

- Additive: no existing behaviour, config or file shape changes, so no migration.
- Nothing prompts the user, so script-driven interaction does not apply.
- No new root folder.
- `node` owns the code and its specs; `architect` owns the docs.
