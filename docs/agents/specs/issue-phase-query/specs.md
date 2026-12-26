# Spec: Issue phase query

- **Status:** Drafting
- **Origin:** #1056
- **Folded by:** #1060

## Goal

A code-only `Issue` entity in `core/lib` wraps the existing GitHub labels and open PRs behind a single phase query for an issue id. The autonomous `auto-fix-all` pipeline (#1014) must continue a re-queued or partly processed issue from its current phase (#1032). That phase comes from one place instead of scattered label checks, so the pipeline never re-derives it from labels and already agreed issue bodies are not rewritten.

## Scope

In scope:

- A phase query in `core/lib`, built on the existing GitHub clients, returning one phase for an issue id.

Out of scope:

- The command and shim that print the start step (#1032).
- The pipeline behaviour that consumes the phase (#1032).
- Any label change.
- Moving other label checks (the `Epic` skip, the `monitor-issues` blocking labels) onto the entity.

The entity exposes only the phase for now. Other state is added when a consumer needs it.

## Key decisions

- The phases are `enhance`, `discuss`, `plan`, `implement` and `monitor`: the same words as the #1032 start steps. There is no `done` or `unknown` phase.
- An open PR wins over every label.
- With several stage labels, the furthest stage wins.
- The query never guesses a phase: it rejects when the phase cannot be determined.
- Labels and PRs are the source of truth. The phase is not stored or cached.
- The change is additive: no existing behaviour, config or file shape changes, so no migration.
- `node` owns the code and its specs; `architect` owns the docs.

## Open points

Left for #1058:

- The name and signature of the new PR lookup method.
- How the same-repository restriction is checked on the returned PR (including a deleted head repository).
- What the query does when the id is a pull request number rather than an issue.
- The error messages for each failure.

## Parts

- [Interface](interface.md)
- [Phase mapping](phase-mapping.md)
- [Open-PR detection](open-pr-detection.md)

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope, Key decisions, Open points | `drop` |
| `interface.md` | `docs/agents/architecture/issue-phase.md` |
| `phase-mapping.md` | `docs/agents/architecture/issue-phase.md` |
| `open-pr-detection.md` | `docs/agents/architecture/issue-phase.md` |
