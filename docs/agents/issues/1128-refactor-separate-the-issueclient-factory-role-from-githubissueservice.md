# Refactor: separate the IssueClient factory role from GithubIssueService

## Context

A knowledge-graph analysis of the repo flagged `GithubIssueService` (`core/lib/services/GithubIssueService.js`) as a bridge between many otherwise separate areas: spec flow, the split-issue commands, create-issue, issue state and the auto-fix-all queue.

The class was extracted to hold the REST-call-plus-file-write logic behind `create`/`fetch`/`update`, so that `context/RepoContext.js` would not reach into `commands/`. Most consumers now use it for something else:

- **`IssueClient` factory:** most importers only call `issueClient(repoPath)` and then work with the client directly.
- **Issue creation:** `create` (which also writes a file under `docs/agents/issues/`) and `createWithLabels`.
- **Small helpers:** `readBody`, `rawString` and `normalizeTitle`, which need none of the injected collaborators.

So the high connectivity comes mostly from the class doubling as the way to get an `IssueClient`.

## What needs to be done

All in `core/`:

- Move the `IssueClient` construction into its own small factory under `lib/utils/github/`, and have the consumers that only need a client depend on that factory.
- Move the stateless helpers (`readBody`, `rawString`, `normalizeTitle`) into a module under `lib/utils/`.
- Keep `GithubIssueService` only for issue creation (`create`, `createWithLabels`), using the factory and the helpers.
- Update the specs accordingly.

## Constraints

- `services/` may depend only on `utils/`.
- Command output and error messages must stay unchanged.
- Behaviour is unchanged: this is a pure refactor.

## Acceptance criteria

- [ ] A factory under `core/lib/utils/github/` builds `IssueClient` instances, with the same `repoPath` resolution and fallback as today.
- [ ] Consumers that only need an `IssueClient` or a helper no longer import `GithubIssueService`.
- [ ] `GithubIssueService` no longer exposes `issueClient`, `readBody`, `rawString` or `normalizeTitle`.
- [ ] Command output and error messages are unchanged.
- [ ] `core/` tests and lint pass.
