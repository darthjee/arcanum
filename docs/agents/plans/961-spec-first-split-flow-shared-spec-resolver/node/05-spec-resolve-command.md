# spec-resolve command
Add `SpecResolve`, built as `new SpecResolve(repoContext, { githubIssueService })`, with `async run(issueId, ...flags)`:

1. Validate the arguments:
   - `issueId` must be numeric;
   - the only allowed flag is `--json`;
   - anything else throws a usage error.
2. Fetch the live issue body with `githubIssueService.issueClient(repoPath).getIssue(id)` and `rawString(issue.body)`. A fetch failure propagates and gives exit `1`.
3. Run `new SpecResolver({ repoPath, ... }).resolve(body)`.
4. Format the result:
   - with `--json`: `JSON.stringify(result)` plus a newline;
   - otherwise: the `KEY=value` lines, in the order and with the `MESSAGE=` wording that [plan.md](../plan.md#shared-contracts) defines.

   Values are single-line by construction. Defensively replace any `\r` or `\n` in a value with a space.
5. Return the string (exit `0`) for every state.

Register `'spec-resolve': { module: 'commands/shared/SpecResolve.js', method: 'run', context: 'repo' }` in `core/lib/core/commands.js`, and mention it in that file's header comment list of `context: 'repo'` commands.

## Files to Change
- `core/lib/commands/shared/SpecResolve.js` — new command.
- `core/lib/core/commands.js` — registry entry and comment.
- `core/spec/lib/commands/shared/SpecResolve_spec.js` — specs with a stubbed `githubIssueService`:
  - `KEY=value` and `--json` output for `none`, `ready`, `not_ready` / `missing` (each `MESSAGE=` variant), `partial` and `invalid`;
  - `WARNING=` lines;
  - a fetch failure throws;
  - a non-numeric id or an unknown flag throws.
