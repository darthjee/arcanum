#!/usr/bin/env bash
# Thin engine_dispatch shim for the "arcanum-split-issue-spec-coverage"
# entrypoint — see docs/agents/architecture/script-engine.md. Fold-map coverage bookkeeping of a spec-driven split: lists the units, records covers/waivers, checks for gaps, writes the parent draft's `## Coverage` table and resolves the titles to issue numbers after the push.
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
# Usage: spec_coverage.sh <repo_path> <id> units|cover <unit> <title>|waive <unit> <reason>|uncover <unit>|check|table <parent_draft>|resolve <draft_file>:<new_id>...
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# arcanum-split-issue-spec-coverage (`KEY=value` lines on stdout; `units`
# prints UNIT=/DROP=, `check` prints STATUS=ok or STATUS=gaps plus GAP=, `table`
# and `resolve` print STATUS=; exit 0, 2 for gaps or invalid input, `resolve`
# is best-effort and always exits 0). A missing <repo_path> is rejected here
# with exit 2.

set -euo pipefail

REPO_PATH="${1:-}"

[[ -n "$REPO_PATH" ]] || {
  echo "Usage: $0 <repo_path> <id> units|cover <unit> <title>|waive <unit> <reason>|uncover <unit>|check|table <parent_draft>|resolve <draft_file>:<new_id>..." >&2
  exit 2
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" arcanum-split-issue-spec-coverage "" --native-only --needs=global-config,gh HOME -- "$@"
