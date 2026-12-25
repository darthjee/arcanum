# Arguments, branch name and check classification

Write the three parts with no side effects, with their tests.

- `args.sh`: `print_usage`, `fail`, `parse_args` setting `VERSION_ARG` (explicit version) or `BUMP_KIND` (`patch`, `minor`, `major`), `ASSUME_YES`, `DRY_RUN`. Usage and exit codes as in the issue. `--help` states that the script stops at a green PR.
- `summary.sh`: `release_branch_name <version>` and `parse_release_branch <name>` (prints the version, or returns non-zero). Strict pattern: `^release/` followed by strict semver `X.Y.Z` and nothing else.
- `checks.sh`: `classify_checks` reads tab-separated lines `kind name status result` on stdin and prints `red`, `pending` or `green`. `kind` is `check` or `status`; empty fields are `-` (bash collapses consecutive tabs). Commit statuses carry their state in `result`.
  - `Codacy*` lines are skipped.
  - Red wins over pending, pending over green. Unknown results are red.
  - The required line is `check` / `test`; a `status` line named `test` does not count.
  - Completed `test` with anything but `SUCCESS` is red.

Tests (`scripts/test_release_parts.sh`): parsing and exit codes; branch names with a `v`, leading zeros, suffixes or shell metacharacters; classification fixtures for red, pending, green, no input, Codacy failing or pending, `test` skipped, `test` absent, unknown result.

## Files to Change
- `scripts/release/args.sh` — new
- `scripts/release/summary.sh` — new
- `scripts/release/checks.sh` — new
- `scripts/test_release_parts.sh` — new
