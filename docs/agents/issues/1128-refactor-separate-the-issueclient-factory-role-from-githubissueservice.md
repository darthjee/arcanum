# Issue: Refactor: separate the IssueClient factory role from GithubIssueService

## Description
A knowledge-graph analysis of the repo flagged `GithubIssueService` (`core/lib/services/GithubIssueService.js`) as a bridge between many otherwise separate areas: spec flow, the split-issue commands, create-issue, issue state and the auto-fix-all queue.

## Problem
The class was extracted to hold the REST-call-plus-file-write logic behind `create`/`fetch`/`update`, so that `context/RepoContext.js` would not reach into `commands/`. Most consumers now use it for something else:

- **`IssueClient` factory:** most importers only call `issueClient(repoPath)` and then work with the client directly.
- **Issue creation:** `create` (which also writes a file under `docs/agents/issues/`) and `createWithLabels`.
- **Small helpers:** `readBody`, `rawString` and `normalizeTitle`, which need none of the injected collaborators.

So the high connectivity comes mostly from the class doubling as the way to get an `IssueClient`.

## Expected Behavior
This is a pure refactor: behaviour, command output and error messages are unchanged.

- [ ] A factory under `core/lib/utils/github/` builds `IssueClient` instances, with the same `repoPath` resolution and fallback as today.
- [ ] Consumers that only need an `IssueClient` or a helper no longer import `GithubIssueService`.
- [ ] `GithubIssueService` no longer exposes `issueClient`, `readBody`, `rawString` or `normalizeTitle`.
- [ ] Command output and error messages are unchanged.
- [ ] `core/` tests and lint pass.

## Solution
All in `core/`:

- Move the `IssueClient` construction into its own small factory under `lib/utils/github/`, and have the consumers that only need a client depend on that factory.
- Move the stateless helpers (`readBody`, `rawString`, `normalizeTitle`) into a module under `lib/utils/`.
- Keep `GithubIssueService` only for issue creation (`create`, `createWithLabels`), using the factory and the helpers.
- Update the specs accordingly.

### Constraints

- `services/` may depend only on `utils/`.
- Command output and error messages must stay unchanged.
- Behaviour is unchanged: this is a pure refactor.

### Scope boundaries

- In scope: the new factory and helper modules, every current consumer of `issueClient`, `readBody`, `rawString` or `normalizeTitle`, their specs and spec fixtures, and any architecture doc that describes these methods.
- Out of scope: renaming `GithubIssueService`, changing `IssueClient` itself, and the other private client builders (such as the one in `AutoFixAllReplyComment`).

### Design decisions

- The refactor is worth doing: each class gets a single role, and consumers import only what they use.
- The factory is `core/lib/utils/github/IssueClientFactory.js`, keeping the `issueClient(repoPath)` method name and the same injectable collaborators (`origin`, `repoContext`, `execFileAsync`, `githubToken`, `fetchFn`, `timeoutMs`).
- The helpers go to `core/lib/utils/issue/IssueText.js`.
- No delegating methods are left on `GithubIssueService`. All consumers are inside `core/`, so they move in the same change.
- A consumer that needs both creation and a client depends on both collaborators.

### Edge cases

- An explicit `repoPath` still wins over the context's `repoPath`.
- A consumer that injects `origin`, `githubToken`, `fetchFn` or `timeoutMs` today must pass the same values to the factory, so injected collaborators are not silently replaced by defaults.

### Testing strategy

- Add specs for the factory and the helpers, moving the matching cases out of the `GithubIssueService` spec.
- Update consumer specs and fixtures to stub the factory.
- The `core/` tests and lint must pass.

### Compatibility and impact

- No change to command output, error messages, performance or token handling.
- No migration, no new script-driven interaction and no new root-level folder.

## Benefits
Each class gets a single role, consumers import only what they use, and `GithubIssueService` stops being a bridge between unrelated areas.
