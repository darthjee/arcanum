#!/usr/bin/env bash
# Thin engine_dispatch shim for the "spec-dialogue" entrypoint — see
# docs/agents/architecture/script-engine.md and
# docs/agents/specs/spec-first-split-flow/interaction.md ("The resolver
# dialogue"). The shared resolver dialogue: resolves the spec an issue
# declares and, when it is not ready, offers (and carries out) the Restore,
# Fix, Repoint and Add-the-pointer options.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: its logic
# lives in core/bin/arcanum. Its arcanum/_lib/migration-status.json status
# is `host-only`, because the dialogue needs the host's real /dev/tty and
# never runs in the container (like `next-step-prompt`): under every
# engine.mode, including docker, it runs native on the host, with no
# warning.
#
# `--needs=gitconfig,gh` is declared because the command fetches the issue
# body from GitHub, runs `git log` and pushes the issue body; `global-config`
# for the config chain. `HOME` is forwarded to the native path's explicit
# env-var allowlist, which native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: spec_dialogue.sh <repo_path> <issue_id> --context discuss|plan|split
#          [--implementation-split] [--restore <commit>] [--fix-path <path>]
#          [--repoint] [--add-pointer-path <path>]
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# spec-dialogue (`KEY=value` lines on stdout; exit 0 resolved or choice
# made, 1 error, 2 rejected action flag, 3 Chat, 4 no TTY fallback, 130
# SIGINT); engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
ISSUE_ID="${2:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || {
  echo "Usage: $0 <repo_path> <issue_id> --context discuss|plan|split [--implementation-split] [--restore <commit>] [--fix-path <path>] [--repoint] [--add-pointer-path <path>]" >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" spec-dialogue "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"
