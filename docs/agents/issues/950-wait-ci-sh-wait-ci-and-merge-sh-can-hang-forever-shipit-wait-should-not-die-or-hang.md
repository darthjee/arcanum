# Issue: wait_ci.sh / wait_ci_and_merge.sh can hang forever; shipit wait should not die or hang

## Description

`auto-fix-all/scripts/wait_ci.sh` (and `wait_ci_and_merge.sh`, which wraps it on the `shipit` path) can block forever when a CI check-run ends up in a state that is neither success nor failure. This issue makes every CI wait bounded and resumable, and reports stuck or overlong checks instead of waiting silently.

## Problem

`auto-fix-all/scripts/wait_ci.sh` has no timeout of its own and loops until every check-run is `success` or one fails. A check-run that stays in a non-terminal-looking state forever (e.g. Codacy Static Code Analysis with conclusion `ACTION_REQUIRED`) is neither success nor failure, so `passed` never equals `total` and the script hangs forever unless the check is matched by `auto-fix-all.ignored_check_patterns`.

Observed on darthjee/tent PR #308 (issue #306): all CI green except Codacy `ACTION_REQUIRED`. The ignore pattern lived in the legacy `.claude/configuration/auto-fix-all.json`, which is never read anymore (`config_common.sh`), so the key resolved to `null`. The architect, on the `auto-shipit` path (`wait_ci_and_merge.sh` -> `wait_ci.sh`), never reported and the PR was never merged.

### Why the shipit path hung

The most likely explanation: when a foreground Bash call runs past its timeout, Claude Code moves it to the background instead of killing it. The still-blocking `wait_ci.sh` (inside `wait_ci_and_merge.sh`) kept running with nothing to make it end, so the architect showed as "waiting on its own background work". The review-approved path probably got lucky, or recovered by reading the timeout differently. No further investigation is planned: with the 9-minute per-call deadline, no call reaches the tool's timeout, so both paths behave the same either way.

## Expected Behavior

- No CI wait (review-approved path or `shipit` path) blocks forever, and no Bash call ever reaches the tool's 10-minute timeout.
- A slow but healthy CI is waited on transparently: the script returns `pending` and the skill re-calls it inline.
- A check stuck in `action_required`/`stale` (not in `auto-fix-all.ignored_check_patterns`) is reported as `stuck`, with its name, instead of waited on silently.
- CI still pending after the overall cap (`auto-fix-all.ci_timeout_minutes`, default 60) is reported as `timeout`.
- On `stuck`/`timeout` the pipeline stops for the user with `OUTCOME=ci-stuck` and leaves the PR open. It never merges.
- `neutral`/`skipped` conclusions count as passing.

## Solution

### Scope

In scope:

- `auto-fix-all/scripts/wait_ci_shell.sh` and `core/lib/commands/auto-fix-all/AutoFixAllWaitCi.js` (shell and native engines, kept in parity).
- `auto-fix-all/scripts/wait_ci_and_merge_shell.sh` and `AutoFixAllWaitCiAndMerge.js`, which only pass the new outcomes through and merge only on `passed`.
- `auto-resolve-issue/steps/process_one_issue.md`, the only skill that calls these scripts, on both the review-approved path and the shipit path.
- Registering one new config key in `shared/lib/config/keys.json`, plus the docs that describe the wait contract (`config-keys.md`, `arcanum-repo-config.md`, the script headers).

Out of scope:

- The legacy-file warning (see [Legacy config file](#legacy-config-file)).
- Anything Codacy-specific. The fix covers every check that lands in a non-terminal or ambiguous state.
- The PR monitor scripts (`auto-monitor-pr`, `auto-monitor-issue-pr`). They are already bounded.

### Design

Each call does one bounded wait, and the skill re-calls the script. The script keeps its internal 5s poll loop but stops at a **per-call deadline of 9 minutes**, safely under the Bash tool's 10-minute (`600000` ms) cap. An env var overrides the deadline so specs can shrink it. The Bash call therefore never times out, which removes the condition that made the shipit run hang (see [Why the shipit path hung](#why-the-shipit-path-hung)).

#### Output contract

The first line is one of:

| First line | Meaning | Following lines |
| --- | --- | --- |
| `passed` | every non-ignored check-run finished with `success`, `neutral` or `skipped` | none (`wait_ci_and_merge` then prints the merged PR's URL) |
| `failed` | at least one finished with `failure`, `cancelled` or `timed_out` | failed check-run names |
| `stuck` | none failed, but at least one finished with `action_required` or `stale` (a state that will never become success on its own) and is not matched by `ignored_check_patterns` | stuck check-run names, plus a hint to add an `auto-fix-all.ignored_check_patterns` entry or resolve the check on the provider's side |
| `pending` | the per-call deadline passed while checks were still queued or in progress | none |
| `timeout` | checks have stayed pending longer than the overall cap (see below) | names of the still-pending check-runs, or a note that no check-run was ever registered |

`failed` takes priority over `stuck`, and `stuck` over `pending`. `neutral` and `skipped` count as passing, the same way GitHub branch protection treats them.

#### Overall cap, with no saved state

The script works out the elapsed time from GitHub itself, so it keeps no state between calls. It takes the earliest `started_at` among the head commit's check-runs, or the head commit's committer date when no check-run has been registered. A new config key, `auto-fix-all.ci_timeout_minutes` (number, default `60`, tiers `repo`/`local`, default tier `repo`, registered in `keys.json`), sets the cap. A new push changes the head SHA, so the clock restarts on its own. Because the time comes from GitHub, `pending` re-calls cannot loop forever, even across context clears.

#### Skill changes (`process_one_issue.md`, both paths)

- `pending`: call the same script again right away, inline. Do **not** use `ScheduleWakeup`. The existing "NEVER poll" rule stays, reworded: polling is the script's job, and the skill re-calls the script only on `pending`.
- `failed`: unchanged (dispatch agents, then re-check).
- `stuck` / `timeout`: stop working on the issue with a new outcome, `OUTCOME=ci-stuck CHECKS="<names>"` (one outcome for both cases, the reason given in the report). The PR is left open. Like `OUTCOME=blocked`, it is passed up to `auto-fix-all`, which pauses for the user. The report suggests adding an `auto-fix-all.ignored_check_patterns` entry or resolving the check on the provider. This becomes a third case where the pipeline asks the user, next to a PR closed without merging and a blocked dispatch. `auto-fix-all`'s docs and outcome handling are updated to match.
- `wait_ci_and_merge` merges only on `passed`, as it does today.

### Alternative solutions considered

- **One pass per call, with the coordinator rescheduling through `ScheduleWakeup`** (as the monitor paths do). Rejected. `process_one_issue.md` deliberately forbids `ScheduleWakeup` for CI, and the run would lose its in-context state between wakeups. A bounded block plus an inline re-call gets the same "never hangs, resumable" result with a smaller change.
- **Only a hard internal timeout, with no `pending` outcome.** Rejected. Slow but healthy CI would be reported as a problem.
- **Counting `action_required` as `failed`.** Rejected as the default. It would send agents to "fix" a check that may need a human to approve it on the provider, and the run could loop forever between fix and re-check.

### Edge cases

- `neutral` / `skipped` count as passing. `action_required` / `stale` count as stuck.
- No check-run ever registered (no CI configured): `pending` until the cap, measured from the commit date, then `timeout` with a "no check-runs registered" note.
- A check queued forever (no runner picks it up): `timeout` after the cap.
- A new commit pushed while waiting: the head SHA is re-read on every iteration, so the cap restarts for the new commit.
- More than 100 check-runs: the existing `per_page=100` limit stays and is noted as a known limitation, out of scope.
- Transient `gh`/API errors: retried silently, as now, and they count against the per-call deadline.

### Backward compatibility

The only caller of these scripts is `auto-resolve-issue/steps/process_one_issue.md`, which ships in the same change, so the three new first-line outcomes break no external consumer. `passed`/`failed` keep their exact current meaning and format. The new config key has a default, so existing repos need nothing.

### Testing strategy

- Native: extend the `AutoFixAllWaitCi*_spec.js` suites (outcomes, transient errors, ignored patterns) with `neutral`/`skipped`/`action_required`/`stale`, the per-call deadline (injected `sleepFn` plus an injected clock) and the overall cap (fixture `started_at` and commit dates). Extend `AutoFixAllWaitCiAndMerge_spec.js` to check that nothing is merged on `stuck`/`pending`/`timeout`.
- Parity: extend `core/spec/bin/autoFixAllWaitCiParity/ci_outcomes_spec.js` and the `…AndMergeParity` counterpart so both engines give the same output for each new outcome. The shell deadline is shortened through the env override.
- `KeyRegistryDefaults_spec.js` covers the new key.

### Performance & security considerations

No new attack surface and no new credentials. Calls end within 9 minutes and runs end within the cap, so the GitHub API is no longer polled forever on a stuck PR.

### Migration needed?

No. No config file changes shape, and the new key falls back to its registry default.

### Legacy config file

Dropped from this issue. Migration `arcanum/migrations/repos/2.4.0/001.sh` already moves the `auto-fix-all` values out of the legacy `.claude/configuration/auto-fix-all.json` into the new config and deletes the file. `docs/guides/arcanum-repo-config.md` deliberately documents that the file is ignored with no warning. The darthjee/tent incident is fixed by running `/arcanum-migrate` there, not by a new warning.

### Other checks

No script-driven interaction (the scripts never prompt anyone) and no new root-level folder.

## Benefits

- `auto-fix-all` / `auto-resolve-issue` runs, especially unattended `shipit` runs, can no longer hang on a PR.
- Stuck checks are named, with a clear fix (an ignore pattern or action on the provider), instead of failing silently.
- Both CI-wait paths behave the same, whatever Claude Code does with a timed-out command.
