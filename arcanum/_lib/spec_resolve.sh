#!/usr/bin/env bash
# Thin engine_dispatch shim for the "spec-resolve" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/specs/spec-first-split-flow/resolver.md. Resolves the spec an
# issue declares, reporting whether it is absent, ready or not ready.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# `--needs=gitconfig,gh` is declared because the command fetches the issue
# body from GitHub and runs `git log`; `global-config` for the config chain.
# `HOME` is forwarded to the native path's explicit env-var allowlist, which
# native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: spec_resolve.sh <repo_path> <issue_id> [--json]
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# spec-resolve (`KEY=value` lines, or one JSON object with --json, on
# stdout, exit 0 for any resolved state; `arcanum: <message>` on stderr,
# exit 1, on failure); engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || {
  echo "Usage: $0 <repo_path> <issue_id> [--json]" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" spec-resolve "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
