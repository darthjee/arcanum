#!/usr/bin/env bash
# Thin engine_dispatch shim for the "issue-body-push" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md#push-guard. Pushes an issue
# body to GitHub through the pointer guard: it fetches the issue's current
# body, protects its `**Spec hub:**` pointer (re-inserting a dropped one,
# refusing a changed one unless --allow-pointer-change) and then PATCHes the
# issue.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# `--needs=global-config,gitconfig,gh` is declared because the command
# fetches and PATCHes the issue through the GitHub REST API (`gh` token),
# reads the config chain (`global-config`) and resolves the repository from
# the `origin` remote (`gitconfig`). `HOME` is forwarded to the native
# path's explicit env-var allowlist, which native's `env -i` would
# otherwise strip.
#
# `--path-arg=3:ro` marks <body_file> (the 3rd argument after `--`, counting
# the repo path) as a read-only mount: it may live outside the repo, in the
# scratchpad or /tmp.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: issue_body_push.sh <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# issue-body-push (`Updated issue #<id> on <owner/repo>`, then
# `POINTER=absent|unchanged|added|reinserted|changed` and zero or more
# `WARNING=<message>` lines on stdout, exit 0; `arcanum: <message>` on
# stderr, exit 1, on failure, with nothing PATCHed); engine_dispatch's own
# errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"
BODY_FILE="${3:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" && -n "$BODY_FILE" ]] || {
  echo "Usage: $0 <repo_path> <id> <body_file> [--title <title>] [--allow-pointer-change]" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" issue-body-push "" --native-only --needs=global-config,gitconfig,gh --path-arg=3:ro HOME -- "$REPO_PATH" "$@"
