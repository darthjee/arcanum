#!/usr/bin/env bash
# Thin engine_dispatch shim for the "auto-fix-all-wait-ci-and-merge"
# migrated entrypoint — see docs/agents/architecture/script-engine.md
# and docs/agents/plans/266-migrate-auto-fix-all-wait-ci-and-merge-entrypoint-to-native-node-js/plan.md
# for the full design/shared contracts. Waits for CI, then merges the
# PR internally — the `shipit`-preapproved merge path only (see issue
# #170) — via either the shell implementation
# (wait_ci_and_merge_shell.sh) or the native one (core/bin/arcanum),
# per engine.mode / arcanum/_lib/migration-status.json.
#
# `HOME` is forwarded to the native path's explicit env-var allowlist —
# the orchestrated native calls (`AutoFixAllWaitCi`, `AutoFixAllGithub`)
# resolve GitHub credentials via `gh auth token` internally (through
# GithubToken.js) once native's `env -i PATH="$PATH"` strips the
# ambient environment down; without it, native-mode auth would fail in
# a way shell-mode never does.
#
# Under engine.mode=docker it runs core/bin/arcanum inside the
# container, now that its migration-status.json status is `"docker"` (#747),
# with the repo mount plus `--needs=global-config,gitconfig,gh`: the
# global arcanum config ($CLAUDE_CONFIG_DIR/arcanum-config.json) and the
# global git config are mounted read-only, and a GitHub token resolved
# on the host is forwarded by name only as `-e GH_TOKEN` (`-e
# GH_HOST`/`-e GH_ENTERPRISE_TOKEN` on a GitHub Enterprise host), never
# as a value in argv. HOME stays in the allowlist for the native path.
# ARCANUM_WAIT_CI_DEADLINE_SECONDS (the per-call wait deadline, see
# wait_ci_shell.sh) is in the allowlist too, so native and docker runs
# see it.
# If docker is unavailable, engine_dispatch falls back to native on the
# host with a warning — see docs/agents/architecture/docker-engine.md#fallback-rules and
# docs/agents/architecture/docker-engine.md#environment.
#
# Usage: wait_ci_and_merge.sh <repo_path> [model_email]
#
# Output: first line is "passed" (merged), "failed", "stuck", "pending"
# or "timeout" (nothing merged) — see wait_ci_and_merge_shell.sh's own
# header for the full behavior contract, including the
# "auto-fix-all.ci_configured" config key that short-circuits a
# zero-check-run head commit straight to an immediate merge instead of
# waiting out the overall cap.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_PATH="${1:?Usage: $0 <repo_path> [model_email]}"
MODEL_EMAIL="${2:-}"

# shellcheck source=../../arcanum/_lib/engine_dispatch.sh
source "${SCRIPT_DIR}/../../arcanum/_lib/engine_dispatch.sh"
engine_dispatch "$REPO_PATH" auto-fix-all-wait-ci-and-merge "${SCRIPT_DIR}/wait_ci_and_merge_shell.sh" --needs=global-config,gitconfig,gh HOME ARCANUM_WAIT_CI_DEADLINE_SECONDS -- "$REPO_PATH" "$MODEL_EMAIL"
