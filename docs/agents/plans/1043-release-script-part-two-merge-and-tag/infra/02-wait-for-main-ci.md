# Wait for CI on main

New `release/main_ci.sh`, `wait_for_main_ci`:

- One `gh api graphql` query for `repository.object(oid: MERGE_SHA)` as a `Commit`: `statusCheckRollup.contexts(first: 100)` with `pageInfo.hasNextPage`, `CheckRun { name status conclusion }` and `StatusContext { context state }`. Pass owner, name and oid as variables.
- A `jq` filter turns it into the same tab-separated lines as `PR_VIEW_FILTER`, fed to `classify_checks`. A null rollup means no checks (pending). `hasNextPage` true is never green. A missing object or unexpected shape is a failed query.
- Loop like `wait_for_green`: two consecutive green polls, `POLL_INTERVAL` and its own full `POLL_TIMEOUT`, failed queries retried and resetting the count. Red exits `3`, timeout exits `5`.
- `checks.sh` stays unchanged.

## Files to Change
- `scripts/release/main_ci.sh` — new.
