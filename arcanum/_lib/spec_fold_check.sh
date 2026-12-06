#!/usr/bin/env bash
# Thin engine_dispatch shim for the "spec-fold-check" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md#preflight-spec_fold_check.
# Read-only check of a pipeline spec: the preflight runs against the base
# ref before the fold edits anything; --verify runs against the fold PR's
# working tree after the fold.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# `--needs=gitconfig,gh` is declared because the command runs `git` against
# the repository and lists open issues from GitHub; `global-config` for the
# config chain. `HOME` is forwarded to the native path's explicit env-var
# allowlist, which native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>
#
# Argument validation (--verify, hub path shape, numeric fold issue) is done
# by the native command.
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# spec-fold-check (`STATUS=pass`, exit 0; or `STATUS=fail` followed by one
# `FAIL=<check>: <detail>` line per failure, exit 1; or
# `arcanum: <message>` on stderr, exit 1, with no STATUS= line, on an
# operational error); engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
FIRST_ARG="${2:-}"

[[ -n "$REPO_PATH" && -n "$FIRST_ARG" ]] || {
  echo "Usage: $0 <repo_path> [--verify] <hub path> <fold issue>" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" spec-fold-check "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
