# Write the runner and its self-test

Create `scripts/run_shell_tests.sh` implementing the **runner interface** from [plan.md](../plan.md#shared-contracts):

- `#!/usr/bin/env bash`, `set -uo pipefail` (not `-e`: failures are collected, not fatal). Header comment explaining usage, the exit-77 skip convention and `SHELL_TEST_TIMEOUT`.
- Resolve the default root from the script's own location (`SCRIPT_DIR/..`), with an optional `<root>` argument overriding it. No absolute paths inline.
- Discovery: `find . \( -name node_modules -o -name .git \) -prune -o -type f -name 'test_*.sh' -print` from the root, then `LC_ALL=C sort`. Skip this runner's own fixture dirs naturally, because the self-test uses its own root.
- Per test: capture stdout and stderr into a temp file. Run `bash "$f" </dev/null` in the background, and start a watcher that sleeps `SHELL_TEST_TIMEOUT` (default 600) then kills the test's process group or PID, `wait` for it and stop the watcher. Use `set -m` or `kill -- -PGID` only if it is reliable on bash 3.2 (macOS) and 5.1 (CI); otherwise kill the PID and its children via `pkill -P`. Record PASS, SKIP (77), TIMEOUT or FAIL (other exit), plus whole-second duration.
- Print a FAIL/TIMEOUT test's captured output indented under its result line. Print the summary and exit 1 if any test failed or timed out, else 0.
- Must work on bash 3.2: no `mapfile`, no associative arrays, no `${var,,}`.

Create `scripts/test_run_shell_tests.sh` (standalone style, a `fail()` helper like the other `scripts/test_*.sh`). It builds a temp fixture root containing:

- `a/test_pass.sh` (exit 0)
- `b/test_fail.sh` (prints a marker on stderr, exit 3)
- `c/test_skip.sh` (prints `SKIP: no widget`, exit 77)
- `d/test_hang.sh` (`sleep 30`)
- `node_modules/x/test_ignored.sh` (exit 1)
- `e/not_a_test.sh` (exit 1)

It runs the runner on that root with `SHELL_TEST_TIMEOUT=2` and asserts the following: exit code 1; one PASS, FAIL (exit 3), SKIP and TIMEOUT line each; the stderr marker printed under the FAIL line; `test_ignored.sh` and `not_a_test.sh` never mentioned; the summary lists `b/test_fail.sh` and `d/test_hang.sh`; and the whole run finishes well under 30 s. It then runs the runner on a root with only `test_pass.sh` and `test_skip.sh` and asserts exit 0.

## Files to Change

- `scripts/run_shell_tests.sh` — new runner.
- `scripts/test_run_shell_tests.sh` — new self-test (discovered by the runner itself).
