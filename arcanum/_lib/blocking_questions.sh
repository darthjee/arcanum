#!/usr/bin/env bash
# Thin engine_dispatch shim for the "blocking-questions-write",
# "blocking-questions-read" and "blocking-questions-resume" entrypoints —
# see docs/agents/architecture/script-engine.md. They maintain the
# `## Blocking questions` section of an issue body: `write` inserts or
# replaces it, `read` lists its entries without writing, and `resume`
# moves the answered questions to `## Autonomous decisions`, removes the
# section and prints the unanswered ones. All three work on the live issue
# body; `write` and `resume` push through the `**Spec hub:**` pointer
# guard.
#
# Native-only: these commands have NO shell implementation (no *_shell.sh
# twin). They are dispatched with `engine_dispatch --native-only`: under
# engine.mode=shell or native they run core/bin/arcanum on the host. Their
# arcanum/_lib/migration-status.json status is `"native"`, so under
# engine.mode=docker they run native on the host with a warning.
#
# `--needs=global-config,gitconfig,gh` is declared because the commands
# fetch (and PATCH) the issue through the GitHub REST API (`gh` token),
# read the config chain (`global-config`) and resolve the repository from
# the `origin` remote (`gitconfig`). `HOME` is forwarded to the native
# path's explicit env-var allowlist, which native's `env -i` would
# otherwise strip.
#
# `--path-arg=N:ro` marks a JSON input file as a read-only mount (it may
# live outside the repo, in the scratchpad or /tmp). It is passed only when
# a file is given: N is 3 for <questions_json_file> and 4 for the
# `--answers` file, counting the repo path.
#
# <repo_path> is forwarded as the first native argument, where the
# `context: 'repo'` dispatcher consumes it, so --prepend-repo-path is not
# used.
#
# Usage: blocking_questions.sh write <repo_path> <id> <questions_json_file>
#        blocking_questions.sh read <repo_path> <id>
#        blocking_questions.sh resume <repo_path> <id> [--answers <json_file>]
#
# Output and exit code: passed through unchanged from core/bin/arcanum
# blocking-questions-<operation> (`KEY=value` lines and `ENTRY=<json>`
# lines on stdout, exit 0; `arcanum: <message>` on stderr, exit 1, on
# invalid input, a fetch or push failure or an unreadable section, with
# nothing pushed); engine_dispatch's own errors/warnings go to stderr. A
# missing argument or an unknown operation prints the usage on stderr and
# exits 1.

set -euo pipefail

usage() {
  echo "Usage: $0 write <repo_path> <id> <questions_json_file>" >&2
  echo "       $0 read <repo_path> <id>" >&2
  echo "       $0 resume <repo_path> <id> [--answers <json_file>]" >&2
  exit 1
}

OPERATION="${1:-}"
REPO_PATH="${2:-}"
ISSUE_ID="${3:-}"

[[ -n "$REPO_PATH" && -n "$ISSUE_ID" ]] || usage

# Drops <operation>: what is left starts with <repo_path>, so its indices
# match --path-arg's.
shift

PATH_ARG=""
case "$OPERATION" in
  write)
    [[ -n "${3:-}" ]] || usage
    PATH_ARG="--path-arg=3:ro"
    ;;
  read) ;;
  resume)
    [[ "${3:-}" == "--answers" && -n "${4:-}" ]] && PATH_ARG="--path-arg=4:ro"
    ;;
  *) usage ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=engine_dispatch.sh
source "${SCRIPT_DIR}/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" "blocking-questions-${OPERATION}" "" --native-only --needs=global-config,gitconfig,gh ${PATH_ARG:+"$PATH_ARG"} HOME -- "$@"
