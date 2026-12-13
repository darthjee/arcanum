# Release after merge in the per-issue pipeline

In `auto-resolve-issue/steps/process_one_issue.md`, add one subsection, "Release after merge". It is referenced from every merged exit, so the release is not copied three times.

- Contents of the subsection:
  - Run `../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"`, resolved relative to the `auto-resolve-issue` skill folder, right after `cleanup-branch`.
  - On exit 0, set `RELEASED=true`. On a non-zero exit, set `RELEASED=false`, and do not retry, stash, discard or `checkout -f`.
  - The release is best-effort: it never changes the outcome from `merged`.
  - This pipeline runs for top-level coordinators (`auto-resolve-issue`, `auto-fix-all`). The nested `auto-new-issue` / `auto-plan-issue` / `auto-fix-issue` runs inside it already never release, so no other change is needed for them.
- At each of the three `cleanup-branch` sites that precede `Report OUTCOME=merged`, add "then follow [Release after merge](#release-after-merge)", and change the report line to `Report OUTCOME=merged RELEASED=<true|false>`.
- Update the outcome list at the top of the file (line ~6) to `OUTCOME=merged RELEASED=<true|false>`.

## Files to Change

- `auto-resolve-issue/steps/process_one_issue.md`: add the "Release after merge" subsection; wire it into the three merged paths; add `RELEASED=<b>` to the merged outcome everywhere it is written.
