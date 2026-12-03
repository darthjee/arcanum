# Plan: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

Issue: [950-wait-ci-sh-wait-ci-and-merge-sh-can-hang-forever-shipit-wait-should-not-die-or-hang.md](../../issues/950-wait-ci-sh-wait-ci-and-merge-sh-can-hang-forever-shipit-wait-should-not-die-or-hang.md)

## Overview

Make every CI wait bounded and resumable. `wait_ci` (shell `wait_ci_shell.sh` and native `AutoFixAllWaitCi`/`PrChecker`) stops each call after a per-call deadline (9 minutes by default) and gains three new first-line outcomes, `stuck`, `pending` and `timeout`. `wait_ci_and_merge` passes them through and merges only on `passed`. `process_one_issue.md` re-calls the script inline on `pending` and reports `OUTCOME=ci-stuck` on `stuck`/`timeout`. Both coordinators (`auto-resolve-issue`, `auto-fix-all`) then ask the user, the same way they do for `blocked`. A new config key, `auto-fix-all.ci_timeout_minutes`, sets the overall cap.

## Agents involved

- [shared](shared.md)
- [scripter](scripter.md)
- [node](node.md)
- [skill-writer](skill-writer.md)

## Shared contracts

### Config key `auto-fix-all.ci_timeout_minutes`

New `keys.json` entry, next to `auto-fix-all.ignored_check_patterns`:

```json
{
  "key": "auto-fix-all.ci_timeout_minutes",
  "type": "number",
  "integer": true,
  "min": 1,
  "tiers": ["repo", "local"],
  "default_tier": "repo",
  "default": 60,
  "description": "Minutes CI may stay pending before wait_ci reports timeout"
}
```

- Shell reads it with `config_chain_read "." auto-fix-all ci_timeout_minutes`. If the result is empty, non-numeric or < 1, it falls back to `60`.
- JS reads it with a new `RepoConfig#getCiTimeoutMinutes()`, which returns a positive integer and falls back to `60` under the same rules.

### Per-call deadline

- Env var `ARCANUM_WAIT_CI_DEADLINE_SECONDS`, default `540` when unset or invalid. `0` is valid and means "a single poll, then `pending` if not decided".
- Both shims (`wait_ci.sh`, `wait_ci_and_merge.sh`) add it to `engine_dispatch`'s env allowlist (next to `HOME`), so native and docker runs see it.
- Within one call, poll, then sleep 5s while undecided. Once elapsed time >= deadline after an undecided poll, print `pending`.

### Output contract (stdout; exit code stays `0` for every outcome)

Classification is done per poll on the **non-ignored** check-runs of the PR's current head SHA, checked in this order:

1. If **total == 0**, there are no check-runs to judge. If the head commit's `commit.committer.date` (`GET /repos/{slug}/commits/{sha}`) is older than the cap, print `timeout` with no following lines. Otherwise the poll is undecided.
2. `failed`: any run with `status == completed` and `conclusion` in `failure`, `cancelled` or `timed_out`. Print `failed`, then those run names, one per line (unchanged).
3. `stuck`: any run with `status == completed` and `conclusion` in `action_required` or `stale`. Print `stuck`, then those run names, one per line.
4. `passed`: every run has `status == completed` and `conclusion` in `success`, `neutral` or `skipped`.
5. `timeout`: otherwise (some still queued or in progress), if `now - min(started_at of all non-ignored runs that have one)` exceeds the cap. Print `timeout`, then the names of the runs not yet completed, one per line. When no run has a `started_at`, use the commit date as in step 1.
6. Otherwise the poll is undecided.

Elapsed time is computed from GitHub timestamps (ISO-8601 `Z`). Shell uses `jq`'s `fromdateiso8601` and `now`, never `date`, for macOS/GNU portability. JS uses `Date.parse` with an injectable `nowFn`. Transient API errors still mean "undecided". A failed commit-date fetch also means "undecided".

`wait_ci_and_merge` merges only when the first line is `passed` (unchanged). Any other output is printed unchanged and nothing is merged.

### Architect outcome (process_one_issue.md → coordinators)

New report line `OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<comma-separated names>"`. `CHECKS` may be empty for a `timeout` with no check-runs. The PR is left open.

## Notes

- Docs (architect-owned, updated in the same PR by the architect when reviewing): `docs/agents/architecture/config-keys.md` (new key row; `wait_ci` contract), `docs/guides/arcanum-repo-config.md` (new key), and `docs/agents/architecture/issue-tags.md`'s shipit paragraph only if its wording of "merges directly once CI passes" needs the new outcomes mentioned.
- No migration: the key has a registry default.
- Known limitation (out of scope): `per_page=100` on check-runs.
