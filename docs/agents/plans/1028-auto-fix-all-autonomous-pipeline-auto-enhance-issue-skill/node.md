# node Plan: Auto-fix-all autonomous pipeline: auto-enhance-issue skill

Main plan: [plan.md](plan.md)

## Shared contracts

Produce the `trusted-comments` entrypoint behind `arcanum/_lib/trusted_comments.sh <repo_path> <id>`: `COMMENT=<json>` lines (`author`, `association`, `createdAt`, `body`), then `COMMENTS=<n>` and `IGNORED=<n>`; `arcanum: <message>` and exit 1 on failure, with no partial output.

Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — List issue comments
Add a read-only method to `IssueClient` that returns all comments of an issue, following every page (`per_page=100`, as `listOpenIssues` does).
Relies on: [autonomous-flow.md#how-the-best-option-is-picked](../../specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#how-the-best-option-is-picked)

### Step 2 — Add the command
Add `TrustedComments` (id validation and usage error, filter on `author_association` in `OWNER`/`COLLABORATOR` only, output as above) and register `trusted-comments` in `core/lib/core/commands.js`. Cover it in specs: excluded authors (including `MEMBER`), multiline bodies, pagination, no comments, bad id and fetch failure. No test calls GitHub.
Relies on: [blocker-handling.md#how-re-queuing-resumes](../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes)

## Files to Change
- `core/lib/utils/github/IssueClient.js` — comment listing.
- `core/lib/commands/shared/TrustedComments.js` — new command.
- `core/lib/core/commands.js` — registration.
- `core/spec/lib/utils/github/IssueClient_spec.js`, `core/spec/lib/commands/shared/TrustedComments_spec.js` — specs.

## CI Checks
- `core`: `make core-check` (CI jobs: `test`, `checks`)
