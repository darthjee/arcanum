# node Plan: Refactor: separate the IssueClient factory role from GithubIssueService

Main plan: [plan.md](plan.md)

## Implementation Steps

### Step 1 — Extract the factory and the helpers
- Add `core/lib/utils/github/IssueClientFactory.js`: a class taking the same injectable deps the service takes for client construction (`origin`, `repoContext`, `execFileAsync`, `githubToken`, `fetchFn`, `timeoutMs`, same defaults), with `issueClient(repoPath)` keeping today's `repoPath ?? repoContext?.repoPath` fallback.
- Add a helpers module under `core/lib/utils/issue/` exporting `readBody`, `rawString` and `normalizeTitle` with unchanged behaviour and error messages. Check for existing equivalents there first and reuse them only if behaviour is identical.
- Add specs for both, moving the relevant cases out of `GithubIssueService_spec.js`.

### Step 2 — Move consumers and slim the service
- Consumers that only need a client depend on the factory (injectable as `issueClientFactory`); helper users import the helpers.
- `GithubIssueService` keeps `create` and `createWithLabels`, using an injectable factory (by default built from its own deps) and the helpers. It no longer exposes `issueClient`, `readBody`, `rawString` or `normalizeTitle`. Update its doc comment.
- `commands/shared/GithubIssue.js` keeps the service for `create` and uses the factory and helpers for `fetch`/`update`, forwarding `origin`, `githubToken`, `fetchFn` and `timeoutMs` to both.
- Update specs and `spec/support/` factories that inject `githubIssueService` for client access. Fix doc comments that mention the moved methods.

## Files to Change
- `core/lib/utils/github/IssueClientFactory.js` — new
- `core/lib/utils/issue/` — new helpers module
- `core/lib/services/GithubIssueService.js`, `core/lib/services/GuardedIssueBodyPush.js`
- `core/lib/commands/shared/`, `core/lib/commands/arcanum-split-issue/` — consumers
- `core/spec/` — matching specs and support factories

## CI Checks
- `core`: `yarn test` and `yarn lint` (or the root `Makefile`'s `core-*` targets)

## Notes
- Command output and error messages must stay unchanged.
