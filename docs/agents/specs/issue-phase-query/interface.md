# Issue phase query: interface

## The entity

- Class `Issue`, in `core/lib/services/`.
- It is bound to a repo context, and its GitHub clients are injectable.
- It has one public method, `phase()`.
- Only the phase is exposed. Other state is added when a consumer needs it.

It is unrelated to `IssueStateService` and `core/lib/commands/shared/IssueState.js`, which read and write the local `.claude/state/issue-<id>.json` cache. The new entity never reads or writes that file, and it is not called "issue state", so the two are not confused.

There is no command and no shim. Those belong to #1032.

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

- The id is not a positive integer. This rejects before any request.
- Repository resolution fails.
- Token resolution fails.
- The PR lookup fails.
- The issue does not exist.
- The label fetch fails.

There are no retries. The caller chooses the fallback: #1032 starts at `enhance`.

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
