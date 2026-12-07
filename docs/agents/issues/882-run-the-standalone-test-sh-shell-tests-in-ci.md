# Issue: Run the standalone test_*.sh shell tests in CI

## Description

The repo's shell scripts have standalone tests written as `test_*.sh` scripts: 13 today, including `arcanum/_lib/test_lock.sh`, `arcanum/_lib/test_engine_dispatch.sh`, `scripts/test_bump_version.sh` and `auto-monitor-pr/scripts/test_monitor_pr_shell.sh`. CI never runs them (`.circleci/config.yml` has no step for them), so they only catch regressions when someone remembers to run them by hand.

Raised while enhancing #868, which adds `arcanum/_lib/test_install_cli.sh` in the same standalone style.

## Problem

All 13 tests were run on 2026-12-07 on a clean clone inside the CI image `darthjee/circleci_node:0.2.1`, with an `https://` origin as CircleCI checks out. 11 pass, in about 45 s natively (about 100 s under amd64 emulation). Three tests are broken:

- `arcanum-update/scripts/test_run_update_install_cli.sh` **fails**: its fixture install copies only some `arcanum/_lib` files, and `config_chain.sh` now sources `key_registry.sh`, which the fixture lacks (`key_registry.sh: No such file or directory`). This is a stale fixture that broke unnoticed because CI never ran it.
- `scripts/test_publish_cli_package.sh` **fails**: it stubs `npm`, `yarn` and `sleep` but not `circleci`. Without a `circleci` CLI, `publish_cli_package.sh` stops early ("No circleci CLI to mint the OIDC token"). With one on `PATH` (a dev machine, or **a real CircleCI job**), it calls the real `circleci run oidc get` and would mint a real npm OIDC token.
- `arcanum/_lib/test_origin_resolution.sh` passes in CI but fails locally when the checkout's origin uses the `ssh://git@host:port/owner/repo.git` form: its expected-value parser only handles `git@…:` and `https://`.

The CI image has every tool the tests use (`bash` 5.1, `git`, `jq`, `node`, `npm`, `yarn`, `curl`, `docker`, `shellcheck`, `make`) except `gh`, which the one test that calls it (`test_monitor_pr_shell.sh`) already stubs. The image has **no** coreutils `timeout`, and neither does macOS. No test needs to be skipped today.

## Expected Behavior

- A `shell-tests` CircleCI job in the `test` workflow finds every `test_*.sh` in the repo (outside `node_modules/` and `.git/`) and runs each one, failing when any test fails or times out.
- The job runs every test even after one fails. It reports which test files failed and shows their output.
- A test whose required tool is missing skips explicitly: it exits `77` with `SKIP: <reason>`, which is reported as `SKIP` and never as a pass. It is never silently ignored.
- `make shell-test` runs the same thing locally.
- All 13 current tests pass in the CI image.

## Solution

### Scope

In scope:

1. A runner script, `scripts/run_shell_tests.sh [<root>]`.
2. A `make shell-test` target that calls the runner, so CI and local runs match.
3. A new `shell-tests` CircleCI job in the `test` workflow.
4. Fixes for the three broken tests, because the job cannot go green without them:
   - `test_run_update_install_cli.sh`: copy `key_registry.sh` (and anything else `config_chain.sh` sources) into the fixture install.
   - `test_publish_cli_package.sh`: add a stub `circleci` executable to its stub `PATH` and assert the OIDC-mint call through the stub.
   - `test_origin_resolution.sh`: also parse `ssh://[user@]host[:port]/owner/repo(.git)` origins.
5. Remove the "not wired into CI" wording from the headers of `scripts/test_bump_version.sh` and `scripts/test_publish_cli_package.sh`.

Out of scope:

- JUnit / `store_test_results` output: no other job in this repo uses it.
- Migrating the shell tests to a framework (bats, shunit2).
- Making the job a required status check: that is a GitHub branch-protection setting, not a repo change.

### Runner design

- **Discovery:** `find "$root" -name 'test_*.sh' -type f`, pruning `node_modules/` and `.git/`, sorted with `LC_ALL=C`. A glob was chosen over a hand-kept manifest so new tests are picked up automatically; a manifest would bring back the "someone has to remember" problem.
- **Execution:** each test runs as `bash "$f" </dev/null` from the repo root. Closing stdin means a test that wrongly prompts fails fast instead of hanging. Every test runs even after an earlier one fails.
- **Time limit:** each test gets a limit (default 600 s, overridable via `SHELL_TEST_TIMEOUT`), enforced in plain bash: the test runs in the background and a watcher kills it at the limit. Plain bash is needed because neither the CI image nor macOS has `timeout`. A timeout counts as a failure.
- **Skips:** exit code `77` (the automake/meson convention) after printing `SKIP: <reason>`. The runner reports it as `SKIP`, and a skip does not fail the job. No test uses this today.
- **Reporting:** one line per test (`PASS` / `FAIL (exit N)` / `SKIP` / `TIMEOUT`, plus duration). A failing test's captured stdout and stderr are printed inline, grouped under its path. A final summary gives counts and lists the failing paths. The runner exits non-zero if any test failed or timed out.

### CI job

A separate `shell-tests` job (not a step inside `checks`), so it runs in parallel and a red X names the shell tests directly. It uses `darthjee/circleci_node:0.2.1` with working directory `~/project` and runs `make shell-test`. It has no contexts and no secrets, and it runs in the `test` workflow with the same tag filter as its siblings.

### Edge cases

- Tests that depend on the machine: no test may read the real checkout's remote, host-installed CLIs (`circleci`, `gh`) or the network without stubbing them. The two violations found (origin parsing, `circleci`) are fixed here.
- The runner's self-test is itself named `test_*.sh`, so the runner discovers and runs it. That is fine, because it points the runner at a temp fixture root, not the repo.
- CircleCI's docker executor runs as root in this image. Tests must not rely on permission failures that root bypasses.

### Testing strategy

- `scripts/test_run_shell_tests.sh`: builds a fixture tree with a passing, a failing, a skipping (exit 77) and a hanging test (with a short `SHELL_TEST_TIMEOUT`), plus one under `node_modules/`. It asserts the per-test lines, the summary, the inline failure output, that `node_modules/` is ignored, and the exit code.
- On the PR, the `shell-tests` job must run green, which also proves the three fixed tests.

### Performance & security

- Runtime is about 1–2 min in its own parallel job, so it does not lengthen the workflow's critical path.
- The `circleci` stub stops `test_publish_cli_package.sh` from minting a real npm OIDC token in a CI job. The job attaches no context, so no `NPM_TOKEN` or Docker Hub credentials are in its environment.

### Project checklist

- **Migration needed?** No: this is CI/test-only.
- **Script-driven interaction?** No: the runner is non-interactive.
- **New root-level folder?** No: the runner lives in the existing `scripts/`.

### Ownership

- `infra`: `.circleci/config.yml` job, `Makefile` target, `scripts/run_shell_tests.sh` and its test, and the `scripts/test_publish_cli_package.sh` fix plus header edits.
- `scripter`: `arcanum/_lib/test_origin_resolution.sh` and `arcanum-update/scripts/test_run_update_install_cli.sh` fixes.

## Benefits

- Shell-script regressions are caught on every PR instead of whenever someone runs a test by hand; two already-broken tests are proof of the gap.
- New `test_*.sh` files are covered automatically.
- Closes a latent risk of a test minting a real npm publishing token inside CI.
