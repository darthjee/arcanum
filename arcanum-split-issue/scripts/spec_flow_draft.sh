#!/usr/bin/env bash
# Thin engine_dispatch shim for the "arcanum-split-issue-spec-flow-draft"
# entrypoint — see docs/agents/architecture/script-engine.md. Records the
# spec hub path and each draft's type in the split manifest
# (<repo>/docs/agents/issues/<id>.split.json), stamps the "Spec hub"
# pointer on each typed draft, and checks the shape of the draft set against
# the recorded flow (Flow A / Flow B).
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: its logic
# lives in core/bin/arcanum. Its arcanum/_lib/migration-status.json status
# is `docker`: under engine.mode=docker it runs core/bin/arcanum inside the
# container. It needs no `--needs` and no `--path-arg`: the manifest and the
# drafts all sit inside the repo mount, which keeps the same absolute path in
# the container, and the command makes no GitHub or config call. If docker
# is unavailable, engine_dispatch falls back to native on the host with a
# warning — see docs/agents/architecture/docker-engine.md#fallback-rules.
#
# `HOME` is forwarded to the native path's explicit env-var allowlist, which
# native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used. Every remaining argument is forwarded verbatim; the native command
# validates them.
#
# Usage: spec_flow_draft.sh <repo_path> <id> suggest-hub "<parent title>"
#        spec_flow_draft.sh <repo_path> <id> hub <hub_path>
#        spec_flow_draft.sh <repo_path> <id> type <draft_file> <type>
#        spec_flow_draft.sh <repo_path> <id> check
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# arcanum-split-issue-spec-flow-draft (`KEY=value` lines on stdout; exit 0
# ok, 1 no recorded flow/hub, 2 rejected input or invalid set). A missing
# <repo_path> is rejected here with exit 2.

set -euo pipefail

REPO_PATH="${1:-}"

[[ -n "$REPO_PATH" ]] || {
  echo "Usage: $0 <repo_path> <id> suggest-hub|hub|type|check [args...]" >&2
  exit 2
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" arcanum-split-issue-spec-flow-draft "" --native-only HOME -- "$@"
