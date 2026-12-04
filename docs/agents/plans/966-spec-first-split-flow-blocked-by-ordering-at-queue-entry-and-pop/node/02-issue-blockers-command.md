# IssueBlockers command

Create `core/lib/commands/shared/IssueBlockers.js` (`context: 'repo'`, method `run(repoPath, id)`). Follow the shape of `SpecResolve.js` / `ResolveAndFetch.js` for building the per-call bundle through `RepoContextFactory`.

- Put the formatting and the satisfaction rule in a small reusable class, e.g. `core/lib/utils/issue/BlockerReport.js`, with:
  - `static fromApi(blockers, repo)`, which returns `[{ blocker, state, reason, satisfied }]`;
  - `static format(list)`, which returns the lines.
  The queue entry check reuses it, so the rule has one definition.
- Cross-repo: `blocker.repository.full_name !== repo` gives `owner/repo#n`.
- Success: print the lines, then `STATUS=ok`, exit 0. Any error (missing origin, missing token, HTTP error): print `STATUS=failed` on stdout, the message on stderr, exit 1.
- Register `'issue-blockers'` in `core/lib/core/commands.js` next to `spec-resolve`, and update the header comment listing.

## Files to Change
- `core/lib/commands/shared/IssueBlockers.js` — new command.
- `core/lib/utils/issue/BlockerReport.js` — shared rule and formatting.
- `core/lib/core/commands.js` — registration.
