# Document the new releases

In `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`, extend the paragraph that begins "The autonomous skills that bootstrap `issue-<id>` themselves also release it…" with:

- `auto-resolve-issue` and the `auto-fix-all` queue release through the shared `process_one_issue.md` "Release after merge" step on `OUTCOME=merged`, reported as `RELEASED=<b>`;
- `auto-resolve-issue` also releases before its report on every declined/failed exit;
- `auto-fix-all` releases before popping a skipped or spec-blocked id;
- `pending`, Retry and Reimplement are not exits and never release;
- `cleanup-branch` itself still checks out and resets the local `main` before the release (see #1007).

Also check `docs/agents/architecture/skill-finish.md` for any description of `auto-resolve-issue`'s exits or of the `OUTCOME=merged` protocol, and add `RELEASED=<b>` / the release there if found.

## Files to Change

- `docs/agents/architecture/branch-bootstrap-and-merge-conflicts.md`: add the auto-resolve-issue / auto-fix-all release rules.
- `docs/agents/architecture/skill-finish.md`: only if it documents the merged outcome or the auto-resolve-issue exits.
