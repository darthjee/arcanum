# Issue phase query: phase mapping

The labels themselves do not change. The query only reads them.

## Label-to-phase table

| Issue state | Phase (step to start at) |
| --- | --- |
| Not yet enhanced (no stage label, `Idea`, `Writting`, `Enhancing`) | `enhance` |
| Enhanced (`Created`) | `discuss` |
| Discussed (`Refined`) | `plan` |
| Planned (`Ready`) | `implement` |
| Open PR | `monitor` |

An open PR wins over every label. See [Open-PR detection](open-pr-detection.md).

## Stage precedence

The order, first match wins, is: open PR, `Ready`, `Refined`, `Created`, otherwise `enhance`.

- The stage labels, furthest first, are `Ready`, `Refined` and `Created`.
- When an issue carries several stage labels, the furthest stage wins: `Created` added again on a `Ready` issue still means `Ready`.
- With none of them the phase is `enhance`, so `Idea`, `Writting` and `Enhancing` need no rule of their own.
- A transient or status label never lowers or raises the phase.
- The stage label names come from `TAG_TO_LABEL` in `core/lib/utils/issue/Tags.js`, not from new string literals.

Examples:

- `Created` with `Enhancing` (an interrupted re-enhancement) is `discuss`.
- `Refined` with `Needs Input` is `plan`.

## Ignored labels

Every label except `Ready`, `Refined` and `Created` is ignored, whether or not it is listed here. The list is illustrative:

- `Ready for Work`, `Enqueued`, `Needs Input`, `Fetched`, `Working`, `Planning`
- `Split`, `Epic`, `Spawned`, `Question`, `shipit`, `auto-shipit`, `Automated`
- `PR`
- The spec type labels

They describe queueing, progress or issue kind, not the stage reached. `PR` in particular is not evidence of an open PR, since it can outlive the PR.

Epics are not special here. Callers skip them before asking.

## Label matching

Label names are matched ignoring case, on the whole name. `ready` matches `Ready`; `Ready for Work` does not.

## Who sets stage labels

Only collaborators can set stage labels, so an outside user cannot move an issue to a later phase through them.
