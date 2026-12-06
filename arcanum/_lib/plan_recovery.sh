#!/usr/bin/env bash
# Thin engine_dispatch shim for the "plan-recovery" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/architecture/spec-pipeline.md. Recovers a plan that went
# stale against its spec: when the fix-step preflight would block with
# `spec changed since planning:`, it shows the spec diff since the plan's
# last commit and offers (and carries out) re-plan, re-stamp (same-hub
# revision change only), keep or chat.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: its logic
# lives in core/bin/arcanum. Its arcanum/_lib/migration-status.json status
# is `host-only`, because the menu needs the host's real /dev/tty and
# never runs in the container (like `spec-dialogue`): under every
# engine.mode, including docker, it runs native on the host, with no
# warning.
#
# `--needs=gitconfig,gh` is declared because the command fetches the issue
# body from GitHub (through the spec preflight) and runs `git log` /
# `git diff`; `global-config` for the config chain. `HOME` is forwarded to
# the native path's explicit env-var allowlist, which native's `env -i`
# would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: plan_recovery.sh <repo_path> <issue_id> <plan_dir>
#          [--diff | --restamp | --replan]
#
# <plan_dir> is repo-relative, as resolve_plan_paths.sh prints PLAN_DIR.
# The action flags are mutually exclusive.
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# plan-recovery (`KEY=value` lines on stdout, or the raw spec diff for
# --diff; exit 0 not stale, choice made or action done, 1 usage error or
# failure, 2 rejected action flag, 3 Chat, 4 no TTY fallback, 130
# SIGINT); engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"
PLAN_DIR="${3:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" && -n "$PLAN_DIR" ]] || {
  echo "Usage: $0 <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" plan-recovery "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
