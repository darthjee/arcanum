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

- The stage labels, furthest first, are `Ready`, `Refined` and `Created`.
- When an issue carries several stage labels, the furthest stage wins: `Created` added again on a `Ready` issue still means `Ready`.
- With none of them the phase is `enhance`, so `Idea`, `Writting` and `Enhancing` need no rule of their own.

## Ignored labels

Every other label is ignored, including:

- `Ready for Work`, `Enqueued`, `Needs Input`, `Fetched`, `Working`, `Planning`
- `Split`, `Epic`, `Spawned`, `Question`, `shipit`
- `PR`
- The spec type labels

They describe queueing, progress or issue kind, not the stage reached. `PR` in particular is not evidence of an open PR, since it can outlive the PR.

Epics are not special here. Callers skip them before asking.

## Label matching

Label names are matched ignoring case, on the whole name. `ready` matches `Ready`; `Ready for Work` does not.

## Who sets stage labels

Only collaborators can set stage labels, so an outside user cannot move an issue to a later phase through them.
