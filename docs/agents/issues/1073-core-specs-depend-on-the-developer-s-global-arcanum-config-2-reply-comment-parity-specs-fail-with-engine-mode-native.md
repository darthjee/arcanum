# Issue: core specs depend on the developer's global arcanum config: 2 reply-comment parity specs fail with engine.mode: native

## Description

The test suites inherit the developer's environment, so their result depends on the machine that runs them. CI passes because it has none of this configuration.

Measured on the `core` suite (4500 specs), changing only the global config tier or the git config:

| Environment | Failures |
| --- | --- |
| Empty global arcanum config | 0 |
| Global `engine.mode: shell` | 0 |
| Global `engine.mode: native` | 2 (`autoFixAllReplyCommentParity/happy_path_spec.js`) |
| Global `engine.mode: docker` | 14 (the same 2, plus `resolve-and-fetch` parity specs and others) |
| Restrictive global git config (signing enabled, etc.) | 5 (`SpecDialogue`, `auto_next.sh` routing, `run-update` parity) |

The shell tests have the same git config exposure: `scripts/test_release_tags.sh` fails when signing is enabled and the signing program fails. `cli/` and `shared/` showed no leak: their specs inject their own `env`.

## Problem

Specs and shell tests pass the developer's `process.env` to the scripts under test, so those follow the developer's `CLAUDE_CONFIG_DIR`, `HOME` and git config.

The 2 `native` failures happen because `resolve_pr_number.sh` is an `engine_dispatch` shim: in `native` mode it runs under `env -i` with only an allowlist of variables, which drops `FAKE_GH_PR_NUMBER`. This is correct product behaviour, only the specs' isolation is missing.

## Expected Behavior

The `core` suite and the shell tests give the same result on every machine, whatever the developer's arcanum and git configuration is.

### Acceptance criteria

- [ ] The full `core` suite passes with a global config that sets `engine.mode` to `shell`, `native` or `docker`.
- [ ] The full `core` suite passes with a global git config that enables commit and tag signing with a failing signing program.
- [ ] The shell tests run through `scripts/run_shell_tests.sh` pass under both conditions above.
- [ ] No spec or shell test run through the runner reads the developer's global arcanum config or git config unless it sets one up itself.

## Solution

Isolate the environment once per test run, not spec by spec.

### `core` suite

Add a Jasmine helper (for example `core/spec/support/isolateEnvironment.js`), listed in `helpers` of `core/spec/support/jasmine.json`, that runs at module load (some spec modules copy `process.env` at import time) and:

- creates a temporary directory with an empty `HOME`, and removes it on process exit;
- sets `HOME` to it and `CLAUDE_CONFIG_DIR` to an empty directory inside it;
- sets `GIT_CONFIG_NOSYSTEM=1` and unsets `GIT_CONFIG_GLOBAL` and `XDG_CONFIG_HOME`.

Setting `HOME` also covers the `$HOME/.claude` fallback. Specs that need a particular config or git config keep setting their own.

`GIT_CONFIG_GLOBAL` is unset rather than pointed at `/dev/null`, because it would override the `.gitconfig` of specs that set their own `HOME`.

### Shell tests

`scripts/run_shell_tests.sh` exports the same isolated environment before running the tests, so every current and future `test_*.sh` gets it. Cover this in `scripts/test_run_shell_tests.sh`.

### Scope

In scope: the `core` suite (`jasmine.json`) and the shell tests run through the runner.

Out of scope:

- `cli/` and `shared/`: they pass under `native`, `docker` and malformed global configs, and under a hostile `HOME`.
- `core`'s `jasmine-docker.json` suite: it needs the real `HOME` to resolve `gh auth token`, and already isolates the config where needed.
- A test script run directly (`bash path/to/test_x.sh`), outside the runner.
- Any change to `engine_dispatch.sh` or other product code.

### Alternatives considered

- **Fix only the failing specs** (`isolateGlobalConfig()` or forwarding variables): leaves every other spec exposed, as the `docker` mode results show.
- **Set the variables in the `package.json` test script**: does not apply to `npx jasmine <file>`.
- **Isolate only `CLAUDE_CONFIG_DIR`**: fixes the arcanum config failures (verified: 0 failures under `native` and `docker`), but leaves the git config and `$HOME` leaks.

### Verification notes

A prototype of the helper removed all config and git config failures. In one full run it had 3 timeouts in `autoFixAllQueueParity` (5000 ms limit); those specs passed when run alone (30 specs, 0 failures), which points to machine load but should be confirmed during implementation. All 23 shell tests pass with the isolated environment.

No migration is needed, and no new root-level folder is introduced.
