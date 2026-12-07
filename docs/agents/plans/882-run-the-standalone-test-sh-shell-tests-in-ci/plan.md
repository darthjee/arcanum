# Plan: Run the standalone test_*.sh shell tests in CI

Issue: [882-run-the-standalone-test-sh-shell-tests-in-ci.md](../../issues/882-run-the-standalone-test-sh-shell-tests-in-ci.md)

## Overview

Add `scripts/run_shell_tests.sh`, which discovers every `test_*.sh` in the repo and runs each one with a per-test time limit, explicit skips and a summary. Wire it into a `make shell-test` target and a new parallel `shell-tests` CircleCI job. Fix the three standalone tests that are broken or depend on the machine, so the job starts green.

## Agents involved

- [infra](infra.md): runner, its self-test, Makefile target, CircleCI job, `scripts/test_publish_cli_package.sh` fix, header and convention docs.
- [scripter](scripter.md): `arcanum-update/scripts/test_run_update_install_cli.sh` and `arcanum/_lib/test_origin_resolution.sh` fixes.

## Shared contracts

**Test contract** (what the runner expects of every `test_*.sh`; the scripter's fixed tests must meet it):

- Discovery: any regular file named `test_*.sh` under the repo root, excluding anything under `node_modules/` or `.git/`. Order: `LC_ALL=C sort` of the paths.
- Invocation: `bash <relative path>` with the **repo root as cwd** and **stdin from `/dev/null`**. No arguments.
- Exit `0` = PASS; exit `77` = SKIP (the test prints `SKIP: <reason>` first); any other exit = FAIL.
- Time limit: `SHELL_TEST_TIMEOUT` seconds (default `600`); exceeding it = TIMEOUT, which counts as a failure.
- Environment: CI image `darthjee/circleci_node:0.2.1`, running as root, origin is `https://github.com/darthjee/arcanum.git`, no `gh`, no `timeout` binary, no `circleci` CLI guaranteed either way. A test must stub any external CLI it reaches (`gh`, `circleci`, `npm` publish paths) and must not depend on the host's origin URL form.

**Runner interface** (`scripts/run_shell_tests.sh`, owned by infra):

- Usage: `scripts/run_shell_tests.sh [<root>]`; `<root>` defaults to the repo root (resolved from the script's own location). Tests run with `<root>` as cwd.
- Output: one line per test, `PASS|FAIL (exit N)|SKIP|TIMEOUT  <path>  (<seconds>s)`. A failing or timed-out test's captured stdout+stderr is printed indented under its line. A final summary line gives counts (`N passed, N failed, N skipped`) and lists the failing paths.
- Exit: `0` if no test failed or timed out (skips allowed), `1` otherwise.

**Make target:** `make shell-test` runs `scripts/run_shell_tests.sh` from the repo root, on the host (no docker compose).

## Notes

- The issue's out-of-scope items stand: no JUnit output, no test framework migration, and making the check required in branch protection is a manual GitHub setting for the owner.
