# Plan: Issue phase query: fold the spec into docs/agents (fold)

Issue: [1060-issue-phase-query-fold-the-spec-into-docs-agents-fold.md](../../issues/1060-issue-phase-query-fold-the-spec-into-docs-agents-fold.md)

## Overview
Fold the issue phase query spec into a new architecture document, list it in the architecture hub, and remove the spec. Documentation only, done by the architect in a single PR.

## Context
The `Issue` entity is implemented (#1064, #1065). Its contract moves from the spec to `docs/agents` before #1032 relies on it.

Spec: [Spec: Issue phase query](docs/agents/specs/issue-phase-query/specs.md)
Spec revision: `sha256:f1559ca4185aeaa8ac4dfeccb80036171eeb3266b578406cb06b358872487ebf`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Preflight and write the architecture document
Before editing anything, run `arcanum/_lib/spec_fold_check.sh <repo_path> docs/agents/specs/issue-phase-query/specs.md 1060`. Stop if it does not print `STATUS=pass`.

Create `docs/agents/architecture/issue-phase.md` from the three parts, as the Fold map says:

- Open with a short intro: what the query is for and that labels and PRs are the source of truth.
- Cover the entity (`core/lib/services/Issue.js`, constructor, `phase()`, its separation from `IssueStateService` and `IssueState.js`), valid ids, phase names, failure behaviour and error messages, performance limits (at most two REST calls, no caching, no retries).
- Cover the label-to-phase table, stage precedence, ignored labels, label matching and who sets stage labels.
- Cover which PR counts, lookup order, `GitHubPullRequestClient#findOpenPr` (delegated by `GitHubClient`), the request, the same-repository check and why forks are excluded.
- Write in present tense, not pasted verbatim. Drop the testing checklist, alternatives considered, compatibility notes and migration remarks. Where the spec and the code differ, write what the code does (for example, `findOpenPr` has its own error message, which `phase()` replaces with its own).
- Turn links between parts into in-document anchors. Do not link to the spec directory.
- End every section that received folded content with ``> Folded from spec `docs/agents/specs/issue-phase-query/specs.md` by #1060.``, alone on its line, once per section.

Add a row for the document to the table in `docs/agents/architecture.md`.

Relies on: [interface.md](../../specs/issue-phase-query/interface.md), [phase-mapping.md](../../specs/issue-phase-query/phase-mapping.md), [open-pr-detection.md](../../specs/issue-phase-query/open-pr-detection.md), [Fold map](../../specs/issue-phase-query/specs.md#fold-map)

### Step 2 — Remove the spec and verify
Last, delete `docs/agents/specs/issue-phase-query/` and its row in `docs/agents/specs.md`. Then run `arcanum/_lib/spec_fold_check.sh <repo_path> --verify docs/agents/specs/issue-phase-query/specs.md 1060` and confirm `STATUS=pass`.

Relies on: [Fold map](../../specs/issue-phase-query/specs.md#fold-map)

## Files to Change
- `docs/agents/architecture/issue-phase.md` — new, the folded content.
- `docs/agents/architecture.md` — new table row.
- `docs/agents/specs/issue-phase-query/` — removed (`specs.md`, `interface.md`, `phase-mapping.md`, `open-pr-detection.md`).
- `docs/agents/specs.md` — remove the "Issue phase query" row.

## Notes
- The preflight passed during discussion; run it again, since another issue could add a pointer to this hub meanwhile.
- Do not rewrite historical issues or plans that mention the spec.
