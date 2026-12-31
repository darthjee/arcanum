# Plan: Forward HOME and CLAUDE_CONFIG_DIR through native dispatch

Issue: [1149-global-config-is-ignored-by-native-commands-engine-dispatch-s-env-i-drops-home-and-claude-config-dir.md](../../issues/1149-global-config-is-ignored-by-native-commands-engine-dispatch-s-env-i-drops-home-and-claude-config-dir.md)

## Overview
Native host dispatch drops `HOME` and `CLAUDE_CONFIG_DIR`, so both global config tiers are silently skipped. Forward the two names from `_engine_dispatch_run_native`, cover it with shell and Jasmine specs through the dispatch path, and update the docs.

## Agents involved

- [scripter](scripter.md)
- [node](node.md)

## Shared contracts

- `_engine_dispatch_run_native` always forwards `HOME` and `CLAUDE_CONFIG_DIR` to `core/bin/arcanum`, each only when set and non-empty, without the caller naming them. `env -i` and the explicit allowlist stay for every other variable. A repeated assignment (a shim that already allowlists either name) is harmless.
- The docker dispatch contract does not change.

## Notes
- `architect` updates `docs/agents/architecture/docker-engine.md` (and `script-engine.md` where it describes the same allowlist) after the two agents finish.
- Out of scope: the docker path, including shims without `--needs=global-config`.
