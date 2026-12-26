# Issue: Issue phase query: write the spec (generation)

**Spec hub:** [docs/agents/specs/issue-phase-query/specs.md](docs/agents/specs/issue-phase-query/specs.md)

## Description

The autonomous `auto-fix-all` pipeline needs a single query for an issue's current phase (#1032), instead of scattered label checks. #1056 is the epic for that code-only Issue entity; it lists what #1032 needs.

This issue generates the spec for #1056. The spec hub is the path in this issue's `**Spec hub:**` pointer.

## Problem

The spec hub named by this issue's pointer does not exist yet, so #1058, #1059 and #1060 have nothing to refine, split or fold.

## Expected Behavior

### Acceptance criteria

- The hub exists at the pointer path, lists the three parts under `## Parts`, and all three exist.
- `arcanum/_lib/spec_resolve.sh` resolves this issue's pointer as `ready`.
- The hub has `Status: Drafting`, `Origin: #1056`, `Folded by: #1060` and a `## Fold map` covering every part and every hub section.
- The spec covers every decision in #1056.
- `docs/agents/specs.md` has the row for the hub.

## Solution

Write the spec only; no code changes. #1056 holds the decisions: transcribe all of them into the spec (no stubs), so that #1058 refines rather than starts from scratch.

### Hub

`docs/agents/specs/issue-phase-query/specs.md`, small, with these fields under the H1:

```markdown
- **Status:** Drafting
- **Origin:** #1056
- **Folded by:** #1060
```

Sections: `## Goal`, `## Scope`, `## Key decisions`, `## Open points`, `## Parts`, `## Fold map`.

`Folded by` is the bare number of the fold sub-issue (#1060, labelled `Spec Fold`). `docs/agents/specs.md` requires a bare `#N`, and `spec_fold_check` and the spec-driven split reject anything else.

### Parts

| Part | Content |
| --- | --- |
| `interface.md` | The entity and its phase query, the phase names, failure behaviour, testing, performance. |
| `phase-mapping.md` | Label-to-phase table, stage precedence, ignored labels, label matching. |
| `open-pr-detection.md` | Which PR counts, lookup order, "no open PR" versus "request failed", security. |

### Interface

- The query lives in `core/lib/services/`, bound to a repo context, with injectable GitHub clients. Class `Issue`, one public method `phase()`, resolving to one of `enhance`, `discuss`, `plan`, `implement`, `monitor`, or rejecting.
- It is unrelated to `IssueStateService` and `commands/shared/IssueState.js`, which read and write the local `.claude/state/issue-<id>.json` cache. The spec says so, and avoids the name "issue state" for the new entity.
- No command and no shim: those belong to #1032.
- The open-PR lookup is a new client method that returns nothing when there is no open PR and rejects when the request fails. `getPr` stays unchanged.
- An id that is not a positive integer rejects before any request.

### Open points left for #1058

- The name and signature of the new PR lookup method.
- How the same-repository restriction is checked on the returned PR (including a deleted head repository).
- What the query does when the id is a pull request number rather than an issue.
- The error messages for each failure.

### Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope, Key decisions, Open points | `drop` |
| `interface.md` | `docs/agents/architecture/issue-phase.md` |
| `phase-mapping.md` | `docs/agents/architecture/issue-phase.md` |
| `open-pr-detection.md` | `docs/agents/architecture/issue-phase.md` |

A new doc rather than a section of `issue-tags.md`: the query also covers PRs and failures, not only labels.

### Index

Add the hub's row to `docs/agents/specs.md` with status `Drafting`.

### Ownership and compatibility

`architect` writes the spec. Documentation only: no migration, no behaviour change, no new root folder, nothing prompts the user.

### Dependencies

None.
