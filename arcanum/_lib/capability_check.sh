#!/usr/bin/env bash
# Thin engine_dispatch shim for the "capability-check" entrypoint — see
# docs/agents/architecture/script-engine.md. Resolves, for each requested
# name of a skill's `requires`/`alternatives` frontmatter, whether the
# current harness can provide it. It only reports; the failure policy
# belongs to the callers.
#
# Native-only: this command has NO shell implementation (no *_shell.sh
# twin). It is dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native it runs core/bin/arcanum on the host. Its
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker it runs native on the host with a warning.
#
# Only `--needs=global-config` is declared (the config chain): the manifest,
# proofs and SKILL.md are read from the arcanum install root, so there is no
# issue to fetch (no `gh`) and no git history to read (no `gitconfig`).
# `HOME` and `ARCANUM_HARNESS` are forwarded to the native path's explicit
# env-var allowlist, which native's `env -i` would otherwise strip. An unset
# or empty `ARCANUM_HARNESS` means `claude-code` (resolved by the command).
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used. <skill_name> is the skill folder name.
#
# Usage: capability_check.sh <repo_path> <skill_name> <name>...
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# capability-check. Stdout is `SKILL=<skill>`, `HARNESS=<harness>`, then one
# block per <name> in argument order (`NAME=`, `STATUS=available|blocked`,
# `CAPABILITY=`, and for blocked names `REASON=`, `MECHANISM=`,
# `DIAGNOSTIC=`). Exit 0 all available, 3 any blocked, 1 error;
# engine_dispatch's own errors/warnings go to stderr.

set -euo pipefail

REPO_PATH="${1:-}"
SKILL_NAME="${2:-}"
FIRST_NAME="${3:-}"

[[ -n "$REPO_PATH" && -n "$SKILL_NAME" && -n "$FIRST_NAME" ]] || {
  echo "Usage: $0 <repo_path> <skill_name> <name>..." >&2
  exit 1
}

shift

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" capability-check "" --native-only --needs=global-config HOME ARCANUM_HARNESS -- "$REPO_PATH" "$@"
