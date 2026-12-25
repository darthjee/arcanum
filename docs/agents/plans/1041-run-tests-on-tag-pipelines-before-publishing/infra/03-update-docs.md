# Update the docs

- `docs/agents/architecture/install-and-release.md`: describe the gate (which checks run on a tag, `coverage-final` left out, the drift check), the credential handling, and the re-run behaviour (check jobs have no side effects; a flaky check is fixed by "Rerun workflow from failed"). Adjust the "Failure and recovery → Order" bullet, since checks now run before `build-and-release`.
- `docs/agents/folder-structure.md`: the `.circleci/` row mentions that `release` runs the checks first.

## Files to Change
- `docs/agents/architecture/install-and-release.md` — release gate section and failure notes.
- `docs/agents/folder-structure.md` — `.circleci/` row.
