# infra Plan: core specs depend on the developer's global arcanum config: 2 reply-comment parity specs fail with engine.mode: native

Main plan: [plan.md](plan.md)

## Shared contracts

Both isolate the same variables, to the same values:

| Variable | Value |
| --- | --- |
| `HOME` | an empty directory inside a per-run temporary directory |
| `CLAUDE_CONFIG_DIR` | an empty (or absent) directory inside the same temporary directory |
| `GIT_CONFIG_NOSYSTEM` | `1` |
| `GIT_CONFIG_GLOBAL` | unset (never `/dev/null`: it would override the `.gitconfig` of specs that set their own `HOME`) |
| `XDG_CONFIG_HOME` | unset |

## Implementation Steps

### Step 1 — Isolate the environment in the runner
In `scripts/run_shell_tests.sh`, after `WORK_DIR` is created, create `$WORK_DIR/home` and export the variables above (`CLAUDE_CONFIG_DIR="$WORK_DIR/claude"`, `unset` the two git variables). The existing `cleanup` trap already removes `WORK_DIR`. Document it in the header comment. Keep it bash 3.2 compatible.

### Step 2 — Cover it in the runner's test
In `scripts/test_run_shell_tests.sh`, run the runner with a hostile outer environment (`CLAUDE_CONFIG_DIR`, `HOME`, `GIT_CONFIG_GLOBAL`, `XDG_CONFIG_HOME` pointing at fixture paths) over a fixture test that asserts each variable was replaced or unset.

## Files to Change
- `scripts/run_shell_tests.sh` — export the isolated environment
- `scripts/test_run_shell_tests.sh` — new case

## CI Checks
- repo root: `make shell-test` (CircleCI job: `shell-tests`)

## Notes
- A test run directly with `bash <path>` is not isolated; this is out of scope by the issue.
- To reproduce the original failure, run the runner with a temporary `HOME` whose `.gitconfig` enables signing with `gpg.program=false`: `scripts/test_release_tags.sh` fails before the change.
