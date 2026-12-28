# node Plan: core specs depend on the developer's global arcanum config: 2 reply-comment parity specs fail with engine.mode: native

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

### Step 1 — Add the isolation helper
Create `core/spec/support/isolateEnvironment.js`. At module load (synchronously, because some spec modules copy `process.env` at import time) it creates a temporary directory with `mkdtempSync`, creates the empty `home/` inside it, applies the variables above to `process.env`, and removes the directory with `rmSync` on `process.on('exit')`. Give it a header comment like `strictConfigKeys.js`. Add it to `helpers` in `core/spec/support/jasmine.json` only; leave `jasmine-docker.json` unchanged, since that suite needs the real `HOME` for `gh auth token`.

### Step 2 — Verify against hostile environments
Run the full suite with a temporary `CLAUDE_CONFIG_DIR` whose `arcanum-config.json` sets `engine.mode` to `shell`, `native` and `docker`, and with a temporary `GIT_CONFIG_GLOBAL` that sets `commit.gpgsign=true`, `tag.gpgsign=true` and `gpg.program=false`. Never edit the developer's real config. Also run it on its own with no other load: the prototype saw 3 timeouts (5000 ms) in `autoFixAllQueueParity` in one full run, which passed alone. If they reproduce with the helper and not without it, find the cause before finishing.

## Files to Change
- `core/spec/support/isolateEnvironment.js` — new helper
- `core/spec/support/jasmine.json` — register the helper

## CI Checks
- `core`: `make core-check` (CircleCI `test` workflow, `core` test and lint jobs)

## Notes
- `support/utils/isolatedGlobalConfig.js` and per-factory isolation stay as they are.
- With an empty `HOME` there is no global git identity. The prototype showed no spec relying on one.
