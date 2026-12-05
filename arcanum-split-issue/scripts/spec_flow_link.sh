#!/usr/bin/env bash
# Thin engine_dispatch shim for the "arcanum-split-issue-spec-flow-link"
# entrypoint — see docs/agents/architecture/script-engine.md. After the
# sub-issues are pushed, applies each one's spec type label and creates the
# "blocked by" edges of the recorded flow (Flow A / Flow B). With no manifest,
# or flow `none` (Flow C), it makes no `gh` call and prints STATUS=skipped.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: its logic
# lives in core/bin/arcanum. Its arcanum/_lib/migration-status.json status
# is `docker`: under engine.mode=docker it runs core/bin/arcanum inside the
# container, with the repo mount plus `--needs=global-config,gh`: the global
# arcanum config is mounted read-only, and a GitHub token resolved on the
# host is forwarded by name only as `-e GH_TOKEN` (`-e GH_HOST` /
# `-e GH_ENTERPRISE_TOKEN` on a GitHub Enterprise host), never as a value in
# argv. There is no `--path-arg`: the manifest lives inside the repo mount.
# If docker is unavailable, engine_dispatch falls back to native on the host
# with a warning — see docs/agents/architecture/docker-engine.md#fallback-rules
# and docs/agents/architecture/docker-engine.md#environment.
#
# `HOME` is forwarded to the native path's explicit env-var allowlist (as
# every other native GitHub-calling shim does) so gh/token resolution keeps
# working under native's `env -i`.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used. Every remaining argument is forwarded verbatim; the native command
# validates them.
#
# Usage: spec_flow_link.sh <repo_path> <id> <draft_file>:<new_issue_id>...
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# arcanum-split-issue-spec-flow-link (`KEY=value` lines on stdout; exit 0
# for STATUS=ok/skipped, 1 for STATUS=failed). A missing <repo_path> is
# rejected here with exit 2.

set -euo pipefail

REPO_PATH="${1:-}"

[[ -n "$REPO_PATH" ]] || {
  echo "Usage: $0 <repo_path> <id> <draft_file>:<new_issue_id>..." >&2
  exit 2
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" arcanum-split-issue-spec-flow-link "" --native-only --needs=global-config,gh HOME -- "$@"
