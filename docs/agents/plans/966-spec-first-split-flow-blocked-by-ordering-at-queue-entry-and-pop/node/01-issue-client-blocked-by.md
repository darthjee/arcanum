# IssueClient blocked_by read

Add `IssueClient#getBlockedBy(id)` to `core/lib/utils/github/IssueClient.js`. It returns the parsed array from `GET /repos/{repo}/issues/{id}/dependencies/blocked_by` through `this._transport.repoRequestJson`, with the error message `Error: could not fetch blockers of #<id> from <repo>`. Paginate with `per_page=100` (follow pages only if the transport already supports it, otherwise one page is fine and the limit goes in the doc comment).

## Files to Change
- `core/lib/utils/github/IssueClient.js` — new read method.
