#!/usr/bin/env bash
# Thin engine_dispatch shim for the "spec-preflight" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md. Composes the spec resolver and
# the drift check into one ok/fail verdict for an issue and its plan folder.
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
# Usage: spec_preflight.sh <repo_path> <issue_id> <plan_dir>
#
# <plan_dir> is repo-relative (as resolve_plan_paths.sh prints PLAN_DIR).
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# spec-preflight (exit 0 for every verdict; `arcanum: <message>` on stderr,
# exit 1, on failure); engine_dispatch's own errors/warnings go to stderr.
# The first two stdout lines are `PREFLIGHT=ok|fail` and `SUMMARY=<summary>`.
# On `PREFLIGHT=fail` there is nothing more. On `PREFLIGHT=ok` a `HUB=<path>`
# line follows (empty for an issue without a spec pointer), then zero or more
# `PART=<path>` lines, one per spec part in resolver order (none for a
# single-file hub). Paths are repo-relative, unquoted, with any `\r`/`\n`
# replaced by a space.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"
PLAN_DIR="${3:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" && -n "$PLAN_DIR" ]] || {
  echo "Usage: $0 <repo_path> <issue_id> <plan_dir>" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" spec-preflight "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
