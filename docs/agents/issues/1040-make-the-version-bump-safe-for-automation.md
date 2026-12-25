# Issue: Make the version bump safe for automation

## Description
Part of #1039 (one-command release script). The release script will run `scripts/bump-version.sh`, which was written to be run by hand. The bump must be safe to run from automation: all checks before the first write, and harmless to run twice.

Owner: `infra`.

## Problem
- A second run with no argument bumps the patch again.
- A second run with the same explicit version can fail because the migrations folder already exists.
- Several failures (generators, missing replacement lines) can happen, or go unnoticed, after files have been written.

## Expected Behavior

### Version argument
- The version argument is **required**. With no argument, the script prints the usage and exits `2` without touching anything. This removes the default patch bump. The release script (#1042) computes `--patch` / `--minor` / `--major` itself and always passes an explicit `X.Y.Z`.
- The version must be strict semver `X.Y.Z` (no `v` prefix, no leading zeros).
- A version lower than the current `arcanum.version` is refused.

### Second run
- If `arcanum.version`, `cli/package.json`, `DEFAULT_VERSION` and the README "Current Version" / "Next Release" lines already show the requested version, print that there is nothing to do, exit `0` and write **nothing**: no doc regeneration and no migrations move. Migrations added to `next/` after the bump stay in `next/`.
- If `arcanum.version` equals the requested version but another of those files does not, fail and say which one. The script does not repair a half-bumped tree; restore it with git.

## Solution

### Checks before any write
All of these run before the first file is modified:

- Argument and current `arcanum.version` are valid semver, and the version is not lower.
- Required tools are available, including `tac`. It is used by `generate_entrypoint_migration_status.sh`, is missing on stock macOS, and its failure there is silent (the issue column comes out blank).
- `cli/package.json` exists, is valid JSON and has a `version` field.
- `bootstrap.sh` and `README.md` contain the lines that will be replaced (today `sed` silently does nothing when they are missing).
- `next/` exists, its `migrations.json` (if present) is valid JSON, and the target version folder does not exist.
- No stale `repos/next/NNN` references (existing guard).

### Generators
`generate_tags_table.sh` and `generate_entrypoint_migration_status.sh` can fail after the version files have been written. Both get an optional output-path override (environment variable). The bump runs them into temporary files **before** writing anything, and moves the results into place during the write phase. A generator failure then leaves the tree untouched.

### Write order
`arcanum.version` is written **last**, so it only shows the new version once everything else succeeded. There is no automatic rollback for a failure during the write phase (e.g. disk error).

### Structure
The script has more than one concern, so split it:

```
scripts/
  bump-version.sh       # entry point: source + main
  bump-version/
    args.sh             # usage, argument validation
    checks.sh           # no-op detection and all pre-write checks
    version_files.sh    # arcanum.version, cli/package.json, bootstrap, README
    generated_docs.sh   # runs the generators into temp files, installs them
    migrations.sh       # next/ roll-over, stale-reference guard and rewrite
```

Each part has a header comment (meant to be sourced, globals read and set, functions used from other files), following #1039.

### Tests
Extend `scripts/test_bump_version.sh` (fixtures must copy `scripts/bump-version/` too, and the generator stubs must honour the output override):

- No argument: usage, exit `2`, tree unchanged.
- Each kind of failed check (lower version, missing pattern in `bootstrap.sh` or README, failing generator): non-zero exit, whole tree unchanged.
- Second run with the same version: exit `0`, tree unchanged, including a migration added to `next/` between the runs.
- Half-bumped tree: non-zero exit, tree unchanged.

### Docs
Update the script's header comment (usage, second-run behaviour) and the `scripts/` row in `docs/agents/folder-structure.md`.

### Alternatives considered
- **Keep the default patch bump and detect an already bumped tree from git tags**: rejected, it depends on local tags being up to date.
- **Roll back on failure (snapshot and restore)**: rejected, more code than running every fallible step before the first write.
- **Re-apply all writes on a second run**: rejected, it could move new pending migrations into an already released version folder.

### Out of scope
- `scripts/release.sh`, `--patch` / `--minor` / `--major` flags, committing and tagging.
- Per-repo migration: none needed, `scripts/` is not part of the release zip.

## Benefits
The release script can run the bump without risking a partial or doubled bump.
