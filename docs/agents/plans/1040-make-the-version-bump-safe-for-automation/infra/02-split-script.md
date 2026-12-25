# Split the bump script

Pure refactor, no behaviour change; the existing test must still pass.

- `scripts/bump-version.sh` keeps the header, `set -euo pipefail`, path globals, the `source` lines and `main`, ending with `{ main "$@"; exit; }` on one line.
- Parts under `scripts/bump-version/`: `args.sh`, `checks.sh`, `version_files.sh`, `generated_docs.sh`, `migrations.sh`.
- Each part has a header comment: meant to be sourced, globals read and set, functions used from other files.
- Update the test's `build_fixture_repo` to copy `scripts/bump-version/`.

## Files to Change
- `scripts/bump-version.sh` — entry point only.
- `scripts/bump-version/*.sh` — new parts.
- `scripts/test_bump_version.sh` — fixtures copy the new folder.
