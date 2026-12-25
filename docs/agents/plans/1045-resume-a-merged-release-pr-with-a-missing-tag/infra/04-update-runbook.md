# Update the runbook

In "Interrupted releases", say that a merged, untagged release is resumed with `scripts/release.sh V`, and list the conditions and refusals. In "Merged, not tagged" make the script the normal way and keep the manual tag for the refused cases (red CI, `main` moved, more than one merged PR, no matching PR). Adjust "Tag created, not pushed": running the script again pushes the existing local tag.

## Files to Change
- `docs/agents/release-runbook.md` — the sections above.
