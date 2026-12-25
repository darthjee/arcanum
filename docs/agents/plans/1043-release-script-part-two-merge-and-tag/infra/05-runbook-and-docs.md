# Runbook and docs

- New `docs/agents/release-runbook.md`: normal use (`--dry-run`, `--yes` and that it publishes), confirmations, exit codes, how to finish or abandon each half state (branch pushed without PR, open PR, merged without tag, tag not pushed), the full manual release (`scripts/bump-version.sh`, branch, PR, squash merge, CI on `main`, tag, push), and a link to the failure and recovery notes of the publish pipeline.
- Link it from `docs/agents/architecture/install-and-release.md`.
- `docs/agents/folder-structure.md`: update the `scripts/` row.

## Files to Change
- `docs/agents/release-runbook.md` — new.
- `docs/agents/architecture/install-and-release.md` — link.
- `docs/agents/folder-structure.md` — `scripts/` row.
