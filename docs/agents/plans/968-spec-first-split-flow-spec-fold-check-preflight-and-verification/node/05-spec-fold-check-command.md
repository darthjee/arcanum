# The spec-fold-check command
New `core/lib/commands/shared/SpecFoldCheck.js`, modelled on `SpecResolve.js`: the constructor takes `repoContext` plus injectable `{ githubIssueService, preflight, verify }`. `run(...args)`:

1. Parse `[--verify] <hub path> <fold issue>`. The hub path must match the canonical shape (`HUB_PATTERN` in `SpecHubPointer.js`: export it, or an `isHubPath` helper, rather than copying it). The issue must be `^[0-9]+$`. No other flags. Otherwise `throw new Error(USAGE)`.
2. Run `SpecFoldVerify#check` or `SpecFoldPreflight#check`. The preflight gets `githubIssueService.issueClient(repoPath)` and the repo's `RepoConfig`.
3. No failures → return `STATUS=pass\n`. Otherwise build `STATUS=fail\n` + `FAIL=<check>: <detail>\n` lines, with `\r`/`\n` in details replaced by spaces, and `throw new DispatchFailure(stdout, 1)`.

Register `'spec-fold-check'` in `core/lib/core/commands.js` next to `spec-resolve`, and add it to the header comment listing the `context: 'repo'` shared commands.

## Files to Change
- `core/lib/commands/shared/SpecFoldCheck.js` — new.
- `core/lib/core/commands.js` — registration.
- `core/lib/utils/spec-hub/SpecHubPointer.js` — export the hub-path check.
