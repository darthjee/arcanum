#!/usr/bin/env bash
# Thin engine_dispatch shim for the "trusted-comments" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#how-the-best-option-is-picked.
# Prints the comments of an issue written by trusted authors (the owner or
# a collaborator), so an autonomous skill can treat them as requirements.
# Comments from anyone else are counted, and their bodies never printed.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# `--needs=global-config,gitconfig,gh` is declared because the command
# fetches the comments through the GitHub REST API (`gh` token), reads the
# config chain (`global-config`) and resolves the repository from the
# `origin` remote (`gitconfig`). `HOME` is forwarded to the native path's
# explicit env-var allowlist, which native's `env -i` would otherwise
# strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: trusted_comments.sh <repo_path> <id>
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# trusted-comments (one `COMMENT=<json>` line per trusted comment, oldest
# first, then `COMMENTS=<n>` and `IGNORED=<n>` on stdout, exit 0;
# `arcanum: <message>` on stderr, exit 1, on failure, with no `COMMENT=`
# lines); engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || {
  echo "Usage: $0 <repo_path> <id>" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" trusted-comments "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
