#!/usr/bin/env bash
# Thin engine_dispatch shim for the "auto-fix-all-resume-step" entrypoint —
# see docs/agents/architecture/script-engine.md. It asks the Issue entity
# for an issue's phase and prints the auto-fix-all pipeline step to start
# at.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# `--needs=global-config,gitconfig,gh` is declared because the command
# queries the issue through the GitHub API (`gh` token), reads the config
# chain (`global-config`) and resolves the repository from the `origin`
# remote (`gitconfig`). `HOME` is forwarded to the native path's explicit
# env-var allowlist, which native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: resume_step.sh <repo_path> <id>
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# auto-fix-all-resume-step: one stdout line,
# `START=<enhance|discuss|plan|implement|monitor>`, exit 0. If the phase
# query fails or returns an unknown value, a warning goes to stderr and the
# line is `START=enhance`, exit 0. A usage error exits 1.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || {
  echo "Usage: $0 <repo_path> <id>" >&2
  exit 1
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" auto-fix-all-resume-step "" --native-only --needs=global-config,gitconfig,gh HOME -- "$@"
