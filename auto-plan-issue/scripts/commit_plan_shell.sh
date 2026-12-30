#!/usr/bin/env bash
# Commit the implementation plan directory created by the auto-plan-issue skill
# Usage: commit_plan.sh <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]...
#
# Stages all files under <plan_dir> and commits them using the repo's
# commit message template (.github/commit_message_template.md), with
# type=docs, scope=plan, subject="add implementation plan", and agent
# fixed to "architect" (auto-plan-issue always commits plans created by
# the architect).
#
# --extra-path <path> (optional, repeatable, only after the five
# positionals) also stages <path> into the same plan commit. Each <path>
# is repo-relative, must start with docs/agents/specs/, contain no ".."
# segment, not be absolute, and exist in the working tree. Every path is
# validated before anything is staged: any violation exits 1 with an
# error line on stderr and nothing staged or committed. Without
# --extra-path the behaviour is unchanged.
#
# Before staging, every "Spec:" line of every top-level *.md file of
# <plan_dir> (plan.md first, then the rest sorted) must be
# "Spec: [<title>](<canonical hub path>)". The first offending line exits 1
# with an error naming its file, and nothing is staged or committed.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=../../arcanum/_lib/push.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/push.sh"
# shellcheck source=../../arcanum/_lib/repo_path.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/repo_path.sh"
# shellcheck source=../../arcanum/_lib/agent_email.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/agent_email.sh"

REPO_PATH="${1:-}"
PLAN_DIR="${2:-}"
ID="${3:-}"
MODEL_NAME="${4:-}"
MODEL_EMAIL="${5:-}"

[[ -n "$REPO_PATH" && -n "$PLAN_DIR" && -n "$ID" && -n "$MODEL_NAME" && -n "$MODEL_EMAIL" ]] || {
  echo "Usage: $0 <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]..." >&2
  exit 1
}

EXTRA_PATHS=()
if [[ $# -gt 5 ]]; then
  shift 5
  while [[ $# -gt 0 ]]; do
    if [[ "$1" != "--extra-path" || $# -lt 2 || -z "$2" ]]; then
      echo "Usage: $0 <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]..." >&2
      exit 1
    fi
    EXTRA_PATHS+=("$2")
    shift 2
  done
fi

repo_path_enter "$REPO_PATH"
require_current_branch >/dev/null

[[ -d "$PLAN_DIR" ]] || { echo "Error: directory not found: $PLAN_DIR" >&2; exit 1; }

SPECS_PREFIX="docs/agents/specs/"
for extra in ${EXTRA_PATHS[@]+"${EXTRA_PATHS[@]}"}; do
  if [[ "$extra" == /* ]]; then
    echo "Error: --extra-path must be repo-relative, not absolute: $extra" >&2; exit 1
  fi
  if [[ "$extra" == ".." || "$extra" == ../* || "$extra" == */.. || "$extra" == */../* ]]; then
    echo "Error: --extra-path must not contain '..': $extra" >&2; exit 1
  fi
  if [[ "$extra" != "$SPECS_PREFIX"* ]]; then
    echo "Error: --extra-path must be under ${SPECS_PREFIX}: $extra" >&2; exit 1
  fi
  [[ -e "$extra" ]] || { echo "Error: --extra-path not found: $extra" >&2; exit 1; }
done

validate_spec_file() {
  local file="$1" line target

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^Spec:[[:space:]] ]] || continue

    target="$(printf '%s\n' "$line" | sed -nE 's|^Spec:[[:space:]]*\[[^]]*\]\(([^[:space:]()]+)\)[[:space:]]*$|\1|p')"
    if [[ -z "$target" ]] || [[ ! "$target" =~ ^docs/agents/specs/[a-z0-9]+(-[a-z0-9]+)*(\.md|/specs\.md)$ ]]; then
      echo "Error: invalid Spec: declaration in ${file}. Required repo-relative hub path: docs/agents/specs/<topic>.md or docs/agents/specs/<topic>/specs.md; offending declaration: ${target:-$line}" >&2
      exit 1
    fi
  done < "$file"
}

validate_spec_declaration() {
  # Byte-order glob sorting, matching the native implementation.
  local LC_ALL=C
  local candidate files

  candidate="${PLAN_DIR}/plan.md"
  if [[ -f "$candidate" ]]; then
    validate_spec_file "$candidate"
  fi

  shopt -s nullglob dotglob
  files=("$PLAN_DIR"/*.md)
  shopt -u nullglob dotglob

  for candidate in ${files[@]+"${files[@]}"}; do
    [[ "${candidate##*/}" != "plan.md" && -f "$candidate" ]] || continue
    validate_spec_file "$candidate"
  done
}

validate_spec_declaration

git add "$PLAN_DIR" ${EXTRA_PATHS[@]+"${EXTRA_PATHS[@]}"}

TRAILERS="$(coauthor_trailers "architect" "$MODEL_NAME" "$MODEL_EMAIL")"

{
  echo "docs(plan): add implementation plan (issue #${ID})"
  if [[ -n "$TRAILERS" ]]; then
    echo
    echo "$TRAILERS"
  fi
} | git commit -F -

push_current_branch
