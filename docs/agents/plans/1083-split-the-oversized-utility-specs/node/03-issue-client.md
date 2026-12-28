# IssueClient

Split the spec (601 lines). Reuse `REPO`, `TOKEN` and the spy-backed context of `githubClient.js`, and `loadFixture` from `githubIssue.js`.

## Files to Change
- `spec/support/factories/githubClient.js` — export `newGitHubContext`.
- `spec/support/factories/issueClient.js` — new: `newIssueClient(fetchFn)` (keeps `timeoutMs: 5`) and the paged `fetch` fake used by `#listOpenIssues` and `#listIssueComments`.
- `spec/lib/utils/github/IssueClient_spec.js` — removed.
- `spec/lib/utils/github/IssueClient/read_issue_spec.js` — `#getIssue`, `#getParent`, `#getBlockedBy`.
- `spec/lib/utils/github/IssueClient/add_blocked_by_spec.js` — `#addBlockedBy`.
- `spec/lib/utils/github/IssueClient/search_and_list_spec.js` — `#searchOpenIssuesUpdatedSince`, `#listOpenIssues`, `#listIssueComments`.
- `spec/lib/utils/github/IssueClient/write_operations_spec.js` — `#addLabel`, `#removeLabel`, `#createIssue`, `#updateIssue` (both blocks), `#postComment`.
- `spec/lib/utils/github/IssueClient/write_errors_spec.js` — `write operation error handling`.
