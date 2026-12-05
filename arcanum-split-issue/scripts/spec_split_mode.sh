#!/usr/bin/env bash
# Thin engine_dispatch shim for the "arcanum-split-issue-spec-split-mode"
# entrypoint — see docs/agents/architecture/script-engine.md. Mode detection (normal / normal_pointer / spec_driven / anomaly), the spec-driven readiness gate, the fallback-mode record and the breakdown hint of /arcanum-split-issue.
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
# validates them (this shim does no parsing).
#
# Usage: spec_split_mode.sh <repo_path> <id> detect|gate|set <normal|normal_pointer>|hint
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# arcanum-split-issue-spec-split-mode (`KEY=value` lines on stdout; `detect`
# prints MODE=/HUB=/OVERRIDE=, `gate` prints STATE=/REASON=/HUB_STATUS=/READY=/
# OPEN_ENHANCEMENT=, `set` prints MODE=, `hint` prints HINT=none or
# HINT_PARENT= plus a HINT_BEGIN..HINT_END block; exit 0, 1 for STATUS=failed,
# 2 for invalid input). A missing <repo_path> is rejected here with exit 2.

set -euo pipefail

REPO_PATH="${1:-}"

[[ -n "$REPO_PATH" ]] || {
  echo "Usage: $0 <repo_path> <id> detect|gate|set <normal|normal_pointer>|hint" >&2
  exit 2
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" arcanum-split-issue-spec-split-mode "" --native-only --needs=global-config,gh HOME -- "$@"
