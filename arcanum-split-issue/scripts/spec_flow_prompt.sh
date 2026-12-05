#!/usr/bin/env bash
# Thin engine_dispatch shim for the "arcanum-split-issue-spec-flow-prompt"
# entrypoint — see docs/agents/architecture/script-engine.md and
# docs/agents/specs/spec-first-split-flow/interaction.md ("Output
# contract"). Asks the split's flow question (Flow A: specs first, Flow B:
# specs and implementation issues now, Flow C: no spec, or Chat) and records
# the answer in the split manifest, <repo>/docs/agents/issues/<id>.split.json.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: its logic
# lives in core/bin/arcanum. Its arcanum/_lib/migration-status.json status
# is `host-only`, because the prompt owns the host's real /dev/tty and
# never runs in the container (like `next-step-prompt`): under every
# engine.mode, including docker, it runs native on the host, with no
# warning.
#
# `--needs=global-config` is declared for the config chain
# (spec_flow / ask_spec_flow). `HOME` is forwarded to the native path's
# explicit env-var allowlist, which native's `env -i` would otherwise strip.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: spec_flow_prompt.sh <repo_path> --issue <id>
#        spec_flow_prompt.sh <repo_path> --issue <id> --recorded
#        spec_flow_prompt.sh <repo_path> --issue <id> --set <flow>
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# arcanum-split-issue-spec-flow-prompt (`KEY=value` lines on stdout; exit 0
# answered/recorded, 1 error, 2 invalid --set value, 3 Chat, 4 no TTY
# fallback, 130 dismissed). A missing <repo_path> is rejected here with
# exit 2.

set -euo pipefail

REPO_PATH="${1:-}"

[[ -n "$REPO_PATH" ]] || {
  echo "Usage: $0 <repo_path> --issue <id> [--recorded | --set <flow>]" >&2
  exit 2
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" arcanum-split-issue-spec-flow-prompt "" --native-only --needs=global-config HOME -- "$@"
