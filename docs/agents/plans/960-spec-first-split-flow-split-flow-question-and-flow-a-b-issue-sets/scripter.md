# Scripter Plan: Spec-first split flow: split flow question and Flow A/B issue sets

Main plan: [plan.md](plan.md)

## Shared contracts

Write three thin `engine_dispatch --native-only` shims. Their usage lines, arguments and output are the ones in [plan.md → Shared contracts](plan.md#shared-contracts). The shims pass output and exit codes through unchanged.

| Shim | Command | `migration-status.json` | Dispatch extras |
| --- | --- | --- | --- |
| `arcanum-split-issue/scripts/spec_flow_prompt.sh` | `arcanum-split-issue-spec-flow-prompt` | `host-only` (owns `/dev/tty`, like `next-step-prompt`) | `--needs=global-config` (config chain), `HOME` |
| `arcanum-split-issue/scripts/spec_flow_draft.sh` | `arcanum-split-issue-spec-flow-draft` | `docker` | none: all files sit inside the repo mount |
| `arcanum-split-issue/scripts/spec_flow_link.sh` | `arcanum-split-issue-spec-flow-link` | `docker` | `--needs=global-config,gh`, `HOME` |

- `<repo_path>` is forwarded as the first native argument, where `context: 'repo'` consumes it. Do not use `--prepend-repo-path`.
- `<draft_file>` in `spec_flow_draft.sh type` is always inside the repo, so no `--path-arg` is needed.

## Implementation Steps

### Step 1 — Add the three shims

Model each shim on `arcanum-create-issue/scripts/start.sh`:

- a header comment naming the entrypoint, saying it is native-only (no `*_shell.sh` twin), and giving the usage line and the exit codes;
- a missing `<repo_path>` rejected with exit `2`;
- `source …/arcanum/_lib/engine_dispatch.sh`, then `engine_dispatch "$REPO_PATH" <command> "" --native-only [extras] -- "$@"`.

Mark the files executable.

### Step 2 — Register the entrypoints

Add the three entries to `arcanum/_lib/migration-status.json` with the statuses above. If the TTY-owning shim needs a host-only comment, add it the way `next-step-prompt` has it. Coordinate with `node`: the routing specs under `core/spec/bin/` exercise these shims.

## Files to Change

- `arcanum-split-issue/scripts/spec_flow_prompt.sh` — new native-only shim.
- `arcanum-split-issue/scripts/spec_flow_draft.sh` — new native-only shim.
- `arcanum-split-issue/scripts/spec_flow_link.sh` — new native-only shim.
- `arcanum/_lib/migration-status.json` — three new entries.

## CI Checks

- `core`: `make core-check`. The routing specs that run the shims live there.

## Notes

- Do not touch `push_sub_issues*.sh`, `create_sub_issue*.sh` or `finish*.sh`. Flow C must keep exactly today's code path.
- The `docker` status of `spec_flow_link` needs the `gh` token forwarding that `arcanum-create-issue-publish` already uses. If the routing spec shows a gap, fall back to `host-only` and tell the coordinator.
