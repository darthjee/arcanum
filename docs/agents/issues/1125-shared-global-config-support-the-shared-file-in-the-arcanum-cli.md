# Shared global config: support the shared file in the arcanum CLI

**Spec hub:** [docs/agents/specs/harness-neutral-global-config/specs.md](docs/agents/specs/harness-neutral-global-config/specs.md)

## Context

The `arcanum` CLI must show and change the shared global config file, `~/.arcanum/config.json` (#1109).

This issue implements part of the spec for #1113. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [CLI](docs/agents/specs/harness-neutral-global-config/cli.md)

## What needs to be done

- CLI (`cli/`): implement the spec in `config get`, `list`, `set`, `unset`, `setup`, `info`, `doctor`, the shortcuts and help, including the `--shared` flag, refusals and read warnings.
- Docs: update the end-user global config and CLI guides.
- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- [ ] `--shared` targets the shared file, and its usage errors are reported.
- [ ] Human and `--json` output name the file and `origin` as the spec says.
- [ ] The end-user guides describe the shared file and tell users to upgrade the CLI.
- [ ] Specs run against a temporary `HOME`.

## Dependencies

Blocked by the global write targeting issue of this split.
