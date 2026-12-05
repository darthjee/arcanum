# Paginated open-issue listing
The preflight must see *every* open issue; the existing `IssueClient.searchOpenIssuesUpdatedSince` uses the search API and stops at 100, and `gh search` tokenisation can't guarantee an exact path match.

Add `IssueClient#listOpenIssues()`: `GET /repos/{repo}/issues?state=open&per_page=100&page=N` through `GitHubTransport.repoRequestArray`, looping until a page has fewer than 100 entries. Drop entries carrying `pull_request`. Return `{ number, title, body, labels: [{ name }] }`. On failure throw `Error: could not list open issues in <repo>`, the same style as the other methods. Read-only.

## Files to Change
- `core/lib/utils/github/IssueClient.js` — new `listOpenIssues`.
