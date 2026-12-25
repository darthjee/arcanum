# Checks, no-op run and write order

`main` runs in this order:

1. **Arguments** (`args.sh`): no argument (or more than one) prints the usage and exits `2`. The version must match strict `X.Y.Z` with no leading zeros (`(0|[1-9][0-9]*)` per field); otherwise exit `2`.
2. **Tools and current state** (`checks.sh`): required tools are available (`jq`, `git`, `find`, `grep`, `sed`, `awk`, `tac`, `mktemp`); `arcanum.version` is valid semver; `cli/package.json` is valid JSON with a `version`; `bootstrap.sh` has the `DEFAULT_VERSION="..."` line; `README.md` has both the "Current Version" and "Next Release" lines, matched with the same patterns the replacement uses.
3. **Second run**: if `arcanum.version` equals the argument and `cli/package.json`, `DEFAULT_VERSION` and both README lines agree, print that there is nothing to do and exit `0`. If only some agree, name the files that differ and exit `1`. This runs before the version-folder and stale-reference checks.
4. **Remaining checks**: the version is not lower than the current one (compare the three fields numerically, not as text); `next/` exists; its `migrations.json`, if present, is valid JSON; the target version folder does not exist; no stale `repos/next/NNN` reference.
5. **Generate** (`generated_docs.sh`): run both generators into a `mktemp -d` folder through `TAGS_TABLE_OUTPUT` / `MIGRATION_STATUS_OUTPUT`, removed by an `EXIT` trap. A failure exits `1` with the tree untouched.
6. **Write**: `cli/package.json`, `bootstrap.sh`, `README.md`, the generated docs, the `next/` roll-over and reference rewrite, and `arcanum.version` **last**.

Install the generated docs with `cat "$tmp" > "$dest"`, not `mv`, so the tracked files keep their mode (`mktemp` output is `0600`).

Update the header comment: required argument, second run, checks, exit codes.

## Files to Change
- `scripts/bump-version.sh` — `main` order and header.
- `scripts/bump-version/args.sh`, `checks.sh`, `version_files.sh`, `generated_docs.sh`, `migrations.sh` — behaviour above.
