# Scripter Plan

Main plan: [plan.md](plan.md)

## Shared contracts
Shell readers must behave like `ConfigChain` as described in [plan.md](plan.md).

Spec: [Harness-Neutral Global Config](docs/agents/specs/harness-neutral-global-config/specs.md)
Spec revision: `sha256:dbbce83690d835af6528ca8746d18a56fce9525b2a95e3fc65edaf5e412c3e4f`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Shell readers
In `global_config.sh` add the shared file location and make the harness location unresolved when `CLAUDE_CONFIG_DIR` and `HOME` are both unset. `global_config_read` returns the effective value (harness when it defines the key, else shared). `config_chain_read` tries all keys in the harness file, then all keys in the shared file. `config_tier_read global` returns the effective value. Writes and the version pointer stay on the harness file. Check that every native shim forwarding `CLAUDE_CONFIG_DIR` also forwards `HOME`.
Relies on: [resolution.md](../../specs/harness-neutral-global-config/resolution.md), [writes.md](../../specs/harness-neutral-global-config/writes.md#terms)

### Step 2 — Shell tests
Cover the cases with a temporary `HOME`, and make existing shell tests that reach the global tier use one.

## Files to Change
- `arcanum/_lib/global_config.sh`, `arcanum/_lib/config_chain.sh`, `test_*.sh`

## CI Checks
- `scripts/run_shell_tests.sh` (CI job: `shell-tests`)
