# Plan: core specs depend on the developer's global arcanum config: 2 reply-comment parity specs fail with engine.mode: native

Issue: [1073-core-specs-depend-on-the-developer-s-global-arcanum-config-2-reply-comment-parity-specs-fail-with-engine-mode-native.md](../../issues/1073-core-specs-depend-on-the-developer-s-global-arcanum-config-2-reply-comment-parity-specs-fail-with-engine-mode-native.md)

## Overview
Isolate the test environment once per run, so results no longer depend on the developer's arcanum or git configuration: a Jasmine helper for the `core` suite, and exports in the shell test runner. No product code changes.

## Agents involved

- [node](node.md)
- [infra](infra.md)

## Shared contracts

No code dependency between the two parts. Both isolate the same variables, to the same values:

| Variable | Value |
| --- | --- |
| `HOME` | an empty directory inside a per-run temporary directory |
| `CLAUDE_CONFIG_DIR` | an empty (or absent) directory inside the same temporary directory |
| `GIT_CONFIG_NOSYSTEM` | `1` |
| `GIT_CONFIG_GLOBAL` | unset (never `/dev/null`: it would override the `.gitconfig` of specs that set their own `HOME`) |
| `XDG_CONFIG_HOME` | unset |
