# Plan: Spec-first split flow: pointer preservation in body rewrites (push guard)

Issue: [964-spec-first-split-flow-pointer-preservation-in-body-rewrites-push-guard.md](../../issues/964-spec-first-split-flow-pointer-preservation-in-body-rewrites-push-guard.md)

## Overview
Add a native-only `issue-body-push` command that, in one process, fetches an issue's current body from GitHub, protects its `**Spec hub:**` pointer with the resolver's parser (`SpecHubPointer`), and PATCHes the issue. A dropped pointer is re-inserted verbatim at the canonical spot; a changed one is refused unless `--allow-pointer-change`; a failed fetch fails closed. A thin `--native-only` shim exposes it, and the five covered body-push paths (`discuss-issue`, `enhance-issue`, `auto-new-issue`, `auto-rewrite-issue`, `arcanum-split-issue`'s parent republish) switch to it. `guard.md` is amended to list `arcanum-split-issue`'s parent republish as covered.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

**Native command** (registered in `core/lib/core/commands.js`):

```js
'issue-body-push': { module: 'commands/shared/IssueBodyPush.js', method: 'run', context: 'repo' }
```

**Shim:** `arcanum/_lib/issue_body_push.sh`

```bash
issue_body_push.sh <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]
```

- Dispatch: `engine_dispatch "$REPO_PATH" issue-body-push "" --native-only --needs=global-config,gitconfig,gh --path-arg=3:ro HOME -- "$REPO_PATH" "$@"` (after `shift`ing the repo path off, exactly as `spec_resolve.sh` does; `<body_file>` is the 3rd argument after `--`).
- Native signature: `run(id, file, ...flags)` (the `context: 'repo'` dispatcher consumes `<repo_path>`). Flags: `--title <title>` (value taken from the next argument) and `--allow-pointer-change`, in any order after `<body_file>`. Anything else is a usage error.
- `<body_file>` is read with `GithubIssueService#readBody` (trailing newlines stripped, path resolved against the process cwd, like `github-issue-update`).

**Stdout on success (exit 0)**, in order:

```text
Updated issue #<id> on <owner/repo>
POINTER=absent|unchanged|added|reinserted|changed
WARNING=<message>        # zero or more
```

- `absent`: neither body has a pointer. `unchanged`: the current pointer is kept verbatim (after normalisation), on any line. `added`: no current pointer, the new body adds one (warns). `reinserted`: the current pointer was dropped (or moved into a fence) and its original line was re-inserted at the canonical spot (warns). `changed`: the pointer was changed under `--allow-pointer-change` (the only way to reach it).
- A kept-but-moved pointer (not at the canonical spot) adds a `WARNING=` line.

**Failure (exit non-zero, nothing PATCHed, `arcanum: <message>` on stderr):** usage error (non-numeric id, missing file argument, unknown flag), unreadable body file (checked before any GitHub call), failed fetch of the current body (fail closed), changed pointer without `--allow-pointer-change`, failed PATCH.

**migration-status.json:** `"issue-body-push": "native"`.

## Notes
- The architect (coordinator) reviews the cross-agent result; no architect-only file changes remain outside the three agent plans.
- `github-issue-update` and its shim/twin stay unchanged; they simply lose their skill callers on the covered paths.
