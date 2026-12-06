#!/usr/bin/env bash
# Thin engine_dispatch shim for the "issue-blockers" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md#blocked-by-ordering. Lists the
# GitHub "blocked by" dependencies of an issue, with a SATISFIED verdict for
# each.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. See
# arcanum/_lib/migration-status.json for its docker-readiness status.
#
# `--needs=global-config,gh` is declared because the command reads the
# config chain and fetches the dependencies from GitHub (read-only). `HOME`
# is forwarded to the native path's explicit env-var allowlist, which
# native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: issue_blockers.sh <repo_path> <issue_id>
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# issue-blockers. Success (exit 0):
#   BLOCKER=<n|owner/repo#n> STATE=<open|closed> REASON=<...> SATISFIED=<yes|no>
#   (one line per blocker, in GitHub's order)
#   STATUS=ok
# Failure (exit 1): stdout is exactly `STATUS=failed`, the reason goes to
# stderr. engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || {
  echo "Usage: $0 <repo_path> <issue_id>" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" issue-blockers "" --native-only --needs=global-config,gh HOME -- "$REPO_PATH" "$@"
