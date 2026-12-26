# Plan: Issue phase query: write the spec (generation)

Issue: [1057-issue-phase-query-write-the-spec-generation.md](../../issues/1057-issue-phase-query-write-the-spec-generation.md)

## Overview
Write the spec for the Issue phase query (hub and three parts) and add its row to the spec index. Documentation only, written by the architect.

## Context
#1056 is the epic for a code-only Issue entity that answers an issue's phase; #1032 consumes it. #1056's body holds the decisions to transcribe. #1058 refines the spec, #1059 splits it and #1060 folds it. The issue file holds the hub fields, the parts table, the interface decisions, the open points and the Fold map.

## Implementation Steps

### Step 1 — Write the hub and its parts
Read #1056 (`gh issue view 1056`) and `docs/agents/specs.md#pipeline-specs`. Create `docs/agents/specs/issue-phase-query/specs.md` with the three field bullets directly under the H1 (`Status: Drafting`, `Origin: #1056`, `Folded by: #1060`) and the sections `## Goal`, `## Scope`, `## Key decisions`, `## Open points`, `## Parts`, `## Fold map`. Copy the Fold map and the open points from the issue. Under `## Parts`, link the parts as bare relative `.md` names.

Then write the parts with every decision in #1056 and in the issue's Interface section, no stubs:

- `interface.md`: class `Issue` in `core/lib/services/`, bound to a repo context with injectable GitHub clients; `phase()`; the five phase names, with no `done` or `unknown`; closed issues and merged or closed PRs do not change the result; failures throw, with no retries or guessing; an id that is not a positive integer rejects before any request; only the phase is exposed; no command or shim; distinct from `IssueStateService` and `commands/shared/IssueState.js`; alternatives considered; `core/spec` testing cases; at most two REST calls, no caching; additive, so no migration; `node` owns the code.
- `phase-mapping.md`: the state-to-phase table; `Ready` > `Refined` > `Created`, otherwise `enhance`; the furthest stage wins; the ignored labels, `PR` included; whole-name, case-insensitive matching; only collaborators set stage labels; epics are not special.
- `open-pr-detection.md`: open PR with head `issue-<id>` of the same repository, whatever the current branch; drafts count; forks and PRs from other branches do not; an open PR wins and is looked up first, without reading labels; a new client method returns nothing for no open PR and rejects on a failed request, `getPr` unchanged; restricting to the same repository stops a fork from forcing `monitor`.

### Step 2 — Index the spec and verify
Add the row to `## Active specs` in `docs/agents/specs.md`, linking `specs/issue-phase-query/specs.md`, with status `Drafting`. Then run `arcanum/_lib/spec_resolve.sh "$PWD" 1057` and check it prints `STATE=ready` with all three parts.

## Files to Change
- `docs/agents/specs/issue-phase-query/specs.md` — new hub.
- `docs/agents/specs/issue-phase-query/interface.md` — new part.
- `docs/agents/specs/issue-phase-query/phase-mapping.md` — new part.
- `docs/agents/specs/issue-phase-query/open-pr-detection.md` — new part.
- `docs/agents/specs.md` — index row.

## Notes
- planned without the declared spec at `docs/agents/specs/issue-phase-query/specs.md` by user choice in discuss-issue
- This issue creates that spec, so its absence is expected.
- #1061 tracks the generation template's `Folded by` wording; write `#1060` as the issue says.
