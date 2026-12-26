# Issue: Issue phase query: split into implementation issues (implementation-split)

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description

The implementation split for #1056, the epic for the code-only `Issue` entity that answers an issue's current phase. #1057 wrote the spec and #1058 refined it, so the hub's `Status` is `Ready`. The hub is the technical source of truth.

This issue has two steps, in this order:

1. The spec-driven split (`/arcanum-split-issue` on this issue), which creates the implementation issues.
2. A small docs PR that sets the hub's `Status` to `Implementing`.

**The split must run before this issue is planned as done or implemented:** the docs PR closes this issue, and the split never commits.

## Problem

The autonomous `auto-fix-all` pipeline needs a single query for an issue's current phase (#1032), instead of scattered label checks. The spec is finished, but no implementation issue exists yet.

## Expected Behavior

- This issue has been split into two implementation sub-issues carrying the same pointer, with issue 2 blocked by issue 1.
- #1060 is blocked by both implementation issues.
- The hub's `Status`, and its row in `docs/agents/specs.md`, are `Implementing`.

## Solution

### Breakdown

| Order | Implementation issue | Contents | Spec | Owner |
| --- | --- | --- | --- | --- |
| 1 | Open-PR lookup: `findOpenPr(branch)` | New method on `GitHubPullRequestClient`, delegated by `GitHubClient`, with the same-repository check and its client specs. `getPr` stays unchanged. | `open-pr-detection.md` | `node` |
| 2 | `Issue` entity and `phase()` query (blocked by 1) | The class in `core/lib/services/`: id validation, PR-first lookup order, label-to-phase mapping, failures, error messages and specs. | `interface.md`, `phase-mapping.md`, and the lookup order in `open-pr-detection.md` | `node` |

### Coverage

The split covers the three parts of the hub's `## Fold map`; the hub's own sections are `drop`. No row is waived.

| Fold-map row | Covered by |
| --- | --- |
| `open-pr-detection.md` | Implementation issue 1 (its lookup order is applied by issue 2) |
| `interface.md` | Implementation issue 2 |
| `phase-mapping.md` | Implementation issue 2 |

### Decisions

- **Two issues, not one or three:** the client method is independently testable and reviewable. `interface.md` and `phase-mapping.md` both describe the one `Issue` class, so splitting them would cut a single class in two.
- **Tests stay with their code:** there is no separate testing issue.
- **No documentation issue:** #1060 folds the spec into `docs/agents/architecture/issue-phase.md`.
- **Out of scope:** the command and shim, and the pipeline behaviour that consumes the phase (#1032); any label change; moving other label checks onto the entity.
- **Status PR:** `architect` edits only the hub and `docs/agents/specs.md`.
- **Compatibility:** additive only, so no migration. Nothing prompts the user, and there is no new root folder.

### Dependencies

Blocked by #1058 (done).

## Benefits

Each implementation issue is small and reviewable on its own, and #1032 gets one place to ask where an issue stands.
