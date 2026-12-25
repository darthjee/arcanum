# Docs
In the runbook, rewrite "Interrupted releases": an open release PR is resumed by running the script again with the same version; list the conditions, and that a CI fix goes to `main` followed by closing the PR and starting over. A flaky check: rerun it, then run the script again. Branch without PR and merged-but-untagged stay manual. Update the `scripts/` row in the folder structure to mention resuming.

## Files to Change
- `docs/agents/release-runbook.md`
- `docs/agents/folder-structure.md`
