#!/usr/bin/env bash
# Thin engine_dispatch shim for the "spec-drift" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md. Computes the content-hash
# revision of a spec hub and its parts (stamp mode), or compares the revision
# stamped in a plan with the current one (check mode). It only reports; the
# failure policy belongs to the callers.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# Only `--needs=global-config` is declared (the config chain): the revision is
# a content hash, so there is no issue to fetch (no `gh`) and no git history
# to read (no `gitconfig`). `HOME` is forwarded to the native path's explicit
# env-var allowlist, which native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: spec_drift.sh <repo_path> <plan_dir>
#        spec_drift.sh <repo_path> --stamp <hub_path>
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# spec-drift (`KEY=value` lines on stdout, exit 0 on success; `arcanum:
# <message>` on stderr, exit 1, on failure); engine_dispatch's own
# errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
FIRST_ARG="${2:-}"

[[ -n "$REPO_PATH" && -n "$FIRST_ARG" ]] || {
  echo "Usage: $0 <repo_path> (<plan_dir> | --stamp <hub_path>)" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" spec-drift "" --native-only --needs=global-config HOME -- "$REPO_PATH" "$@"
