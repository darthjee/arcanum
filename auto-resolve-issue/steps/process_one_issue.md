# Process One Issue Through to a Terminal Outcome

You are the **architect**, processing a single issue id (`<id>`, given in `ARGUMENTS`) for the per-issue pipeline (run by `auto-resolve-issue`, and by `auto-fix-all` for each queued issue). Run this entire file to completion and then report one of:

```text
OUTCOME=merged RELEASED=<true|false>
```

or

```text
OUTCOME=closed PR_NUMBER=<n>
```

or

```text
OUTCOME=blocked AGENT=<agent-name> ACTION=<description>
```

or

```text
OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"
```

(`REASON` is the nested run's `FINISH_SUMMARY` in Steps 3 and 4, or the verbatim `spec_preflight.sh` `SUMMARY` or `spec scope divergence: …` reason when the spec failure comes from the PR phase.)

or

```text
OUTCOME=pending PR_NUMBER=<n>
```

or

```text
OUTCOME=ci-stuck PR_NUMBER=<n> REASON=<stuck|timeout> CHECKS="<comma-separated names>"
```

You have no `ScheduleWakeup` and no `AskUserQuestion` — the coordinator that spawned you handles the `clear_context` handoff or restart between issues, deciding what to do about a closed PR, a blocked specialist dispatch and stuck or timed-out CI (`auto-resolve-issue` asks the user; `auto-fix-all` flags the issue `Question` and moves on), passing a spec failure on without asking anything, and rescheduling itself when the PR is still pending a terminal state. Everything else (implementation, PR comments, CI failures, the pre-approval shortcut) is yours to handle autonomously, exactly as before.

Your invocation prompt also carries `REPO_PATH` (the target project's root, resolved once by the coordinator before spawning you) — thread it through explicitly as the leading argument to every script call below that resolves the GitHub repo, and pass it along unchanged into every nested `steps/run.md` you read directly (never re-resolve it from `pwd`).

Your invocation prompt may also carry `REFRESH_ISSUE=true`. It is off by default; when present, run [Refresh the issue file](#refresh-the-issue-file) between Steps 1 and 2.

## 1. Bootstrap the issue branch, merged up to date with main

```bash
scripts/checkout_from_main.sh "$REPO_PATH" <id>
```

> Resolve `scripts/checkout_from_main.sh` relative to the `auto-fix-all` skill folder.

This fetches `origin`, then either reuses branch `issue-<id>` — merging `origin/main` into it (`--no-edit`) if it already exists locally or remotely, e.g. because `discuss-issue` already prepared it — or creates it fresh from `origin/main` if it doesn't exist at all. Every issue always starts from a branch merged up to date with `main`, without discarding planning/discussion work already committed to it. Parse `STATUS` from its output:

- **`STATUS=ok`**: continue below.
- **`STATUS=conflict`**: apply the same responsible-agent-selection approach as [handle_comment.md](handle_comment.md)'s "Choosing the responsible agent(s)" section, treating each conflicted path the script printed like a failed check-run name — dispatch the responsible specialist(s) (or resolve it yourself, as architect, if none seem responsible) to fix the conflict, then run `git -C "$REPO_PATH" add` on the resolved paths and `git -C "$REPO_PATH" commit` with no message argument (the merge-commit message `git merge --no-edit` already prepared is reused as-is) — never bare `git add`/`git commit`, which would operate against the Bash tool's ambient cwd instead of the target repo. No user interaction. If a dispatch is blocked (see [handle_comment.md](handle_comment.md)'s "Dispatching" → "If a dispatch is blocked"), stop immediately and report that same `OUTCOME=blocked AGENT=<agent-name> ACTION="<description>"` at the top level — do not continue any further. Otherwise, continue below.

## Refresh the issue file

Only with `REFRESH_ISSUE=true`; otherwise go straight to Step 2. It rewrites the issue file from the live issue body, so that a stale file on a reused branch never wins over it, and so that Step 2 finds `STATUS=existing` instead of restructuring the refined body on a fresh branch. An existing plan is kept.

1. Remove every existing issue file for `<id>`, so a title change never leaves two:

   ```bash
   rm -f "$REPO_PATH"/docs/agents/issues/<id>-*.md "$REPO_PATH"/docs/agents/issues/<id>_*.md
   ```

2. Write the live body:

   ```bash
   ../../discuss-issue/scripts/github.sh fetch "$REPO_PATH" <id>
   ```

   It prints `FILE=<path>`. A non-zero exit, or a written body that is only `null`, is a failure. On failure, delete the `null` file if one was written and restore the removed tracked files (`git -C "$REPO_PATH" checkout HEAD -- <removed paths>`).
3. Stage the change, including any removed file, and check for one:

   ```bash
   git -C "$REPO_PATH" add -A -- ':(glob)docs/agents/issues/<id>[-_]*.md'
   git -C "$REPO_PATH" status --porcelain -- ':(glob)docs/agents/issues/<id>[-_]*.md'
   ```

   No output means the file is already current: skip the commit. Otherwise commit (never by hand):

   ```bash
   ../../auto-new-issue/scripts/commit_issue.sh "$REPO_PATH" <FILE> <id> "<your AI model name>" "<your AI model noreply email>"
   ```

A failed fetch or commit stops this issue immediately: report `OUTCOME=blocked AGENT=architect ACTION="<error>"` at the top level.

## 2. Create the issue file

Read [../../auto-new-issue/steps/run.md](../../auto-new-issue/steps/run.md) and follow all its steps for `<id>`, carrying `REPO_PATH` forward unchanged, **with `NESTED=true`**. Its final step commits the issue file — do not commit it again here. The nested run ends by returning a `FINISH_*` block instead of a report; do not relay or merge it, since the per-issue pipeline keeps its own `OUTCOME=...` protocol (see "Nested runs" in [Skill Finish](../../docs/agents/architecture/skill-finish.md#nested-runs)). You're already running as the architect; do not spawn another `Agent(architect)` for this — just follow the steps directly.

Once that finishes, push a `fetched` status tag onto the live GitHub issue, to signal it has been fetched/checked:

```bash
scripts/github.sh add-tag "$REPO_PATH" <id> fetched
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder. This is per-issue pipeline signaling — it does not belong in `auto-new-issue/steps/run.md` itself, since that flow is also read by the manual `/new-issue` skill.

## 3. Create the plan

Read [../../auto-plan-issue/steps/run.md](../../auto-plan-issue/steps/run.md) and follow all its steps for `<id>`, carrying `REPO_PATH` forward unchanged, **with `NESTED=true`**. Its final step commits the plan files — do not commit them again here. The nested run ends by returning a `FINISH_*` block instead of a report; do not relay or merge it, since the per-issue pipeline keeps its own `OUTCOME=...` protocol (see "Nested runs" in [Skill Finish](../../docs/agents/architecture/skill-finish.md#nested-runs)). You're already running as the architect; do not spawn another `Agent(architect)` for this — just follow the steps directly.

If the block has `FINISH_STATUS=failed`, the plan step failed: stop processing this issue immediately and do not swap the tags below and do not continue to Step 4. Report it at the top level, the same way a blocked step is reported elsewhere in this file:

- If `FINISH_SUMMARY` starts with `spec not ready:` or `spec scope divergence:` (the declared spec is not ready, or the spec and the issue diverge in scope), report `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"`. This is a spec failure, not a blocked dispatch: the coordinator passes it on without asking anything. Leave the issue's tags as they are (the `fetched`/`working` swap has not happened; this applies to the plan step only).
- Any other failure keeps `OUTCOME=blocked AGENT=architect ACTION="<FINISH_SUMMARY>"`.

Otherwise, once that finishes, swap the `fetched` tag for `working` on the live GitHub issue, to signal implementation is starting:

```bash
scripts/github.sh remove-tag "$REPO_PATH" <id> fetched
scripts/github.sh add-tag "$REPO_PATH" <id> working
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder. Same rationale as above — this belongs in the per-issue pipeline's own flow, not in `auto-plan-issue/steps/run.md`, since that flow is also read by the manual `/plan-issue` skill.

## 4. Implement and open/mark-ready the PR

Read [../../auto-fix-issue/steps/run.md](../../auto-fix-issue/steps/run.md) and follow all its steps for `<id>`, carrying `REPO_PATH` forward unchanged, **with `NESTED=true`**. By the end of this, the branch has been implemented, committed, pushed, and a PR exists (opened by that skill, since no PR existed yet for this fresh branch). The nested run ends by returning a `FINISH_*` block instead of a report; do not relay or merge it, since the per-issue pipeline keeps its own `OUTCOME=...` protocol (see "Nested runs" in [Skill Finish](../../docs/agents/architecture/skill-finish.md#nested-runs)). You're already running as the architect; do not spawn another `Agent(architect)` for this — just follow the steps directly.

If the block has `FINISH_STATUS=failed`, the implementation step failed: stop processing this issue immediately and report it at the top level, the same way a blocked step is reported elsewhere in this file — do not continue to Step 5:

- If `FINISH_SUMMARY` starts with `spec not ready:`, `spec scope divergence:` or `spec changed since planning:` (the declared spec is not ready, the spec and the issue diverge in scope, or the spec changed since the plan was written), report `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"`. This is a spec failure, not a blocked dispatch: the coordinator passes it on without asking anything. The issue keeps its `working` tag (the swap in Step 3 has already happened), the same as a fix-step `blocked`.

  `OUTCOME=spec-blocked` can also come later, from the PR phase: the spec preflight or a `spec scope divergence:` report in "If CI `failed`", in the shipit `failed` branch, or in "If `commented`" below. There too the issue keeps its `working` tag, and the PR stays open with any commits already pushed.
- Any other failure keeps `OUTCOME=blocked AGENT=architect ACTION="<FINISH_SUMMARY>"`.

Otherwise, record the issue's title (from the issue file) and the PR number from the block's `FINISH_PR` — you will need them below.

## 5. Check for pre-approval

Pre-approval is expressed via a `shipit` label on the GitHub issue — `shipit` is human-only, so this is the sole source (no script ever adds or removes it):

```bash
scripts/github.sh has-shipit-label "$REPO_PATH" <id>
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

- **Exits 0** — the issue is pre-approved. Skip straight to "If pre-approved via shipit" below.
- **Exits 1** — continue to "Monitor the PR" below.

## Monitor the PR

Run one bounded check:

Read [../../auto-monitor-issue-pr/steps/run.md](../../auto-monitor-issue-pr/steps/run.md) and follow it for `<id>`, carrying `REPO_PATH` forward unchanged. It resolves the PR for the current branch and performs exactly one bounded check — no blocking, no internal loop — then reports the outcome. The first output line is `pending`, `merged`, `closed`, `approved`, or `commented`.

### If `pending`

Nothing terminal happened this pass, and you (the architect) have no `ScheduleWakeup` to reschedule yourself. Resolve `<pr_number>` first:

```bash
scripts/github.sh pr-number "$REPO_PATH"
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

Stop processing this issue immediately and report `OUTCOME=pending PR_NUMBER=<pr_number>` at the top level — do not loop or retry internally, and do not go back to "Monitor the PR" yourself. The coordinator that spawned you owns rescheduling.

### If `merged`

Run cleanup (the script infers the branch name from the issue ID):

```bash
scripts/github.sh cleanup-branch "$REPO_PATH" <id>
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

Then follow [Release after merge](#release-after-merge).

Report `OUTCOME=merged RELEASED=<true|false>`. Done — stop here.

### If `closed`

Resolve `<pr_number>` first:

```bash
scripts/github.sh pr-number "$REPO_PATH"
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

Report `OUTCOME=closed PR_NUMBER=<pr_number>`. Done — stop here. Do not ask the user anything; that's the coordinator's job.

### If approved via review

Reached only from "Monitor the PR" → `approved` — a human approved the PR via GitHub review. Claude Code's own permission classifier still confirms the merge call below; that confirmation is a separate, deliberate gate from GitHub review and is untouched by `shipit` (see "If pre-approved via shipit" below for the pre-approved path).

1. Remove planning artifacts and commit (never commit this by hand):

   ```bash
   scripts/cleanup_artifacts.sh "$REPO_PATH" <issue_file> <plan_dir> <id> "<your AI model name>" "<your AI model noreply email>"
   ```

   > Resolve `scripts/cleanup_artifacts.sh` relative to the `auto-fix-all` skill folder.

   `<issue_file>` and `<plan_dir>` are the same paths resolved by `../auto-plan-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>` (re-run it here, resolved relative to the `auto-plan-issue` skill folder, if you no longer have them at hand).
2. Wait for CI:

   ```bash
   scripts/wait_ci.sh "$REPO_PATH"
   ```

   > Resolve `scripts/wait_ci.sh` relative to the `auto-fix-all` skill folder.
   >
   > **NEVER use `ScheduleWakeup` or a self-waking loop to wait for CI.** Polling is the script's job: call `scripts/wait_ci.sh` directly and let it block. Each call returns within about 9 minutes, so when invoking it via the Bash tool, set `timeout: 600000` (10 minutes — the tool's maximum). On `pending`, call the same script again immediately, inline.

   Each call judges the check-runs registered on the PR's head commit, regardless of which CI provider runs them. The first output line is `passed`, `failed`, `stuck`, `pending`, or `timeout`; on `failed`, `stuck` and `timeout`, subsequent lines are check-run names (a `timeout` may have none).

#### If CI `pending`

CI is not decided yet. Run step 2 above (`wait_ci.sh`) again immediately, with the same arguments. There is no limit on these re-calls: the script itself reports `timeout` once CI has been pending too long.

#### If CI `passed`

Before merging, run (resolve the path relative to this file's directory):

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-resolve-issue permission.prompt
```

On a non-zero exit, do not merge: relay the `DIAGNOSTIC=` lines (or the error) and stop, reporting `OUTCOME=blocked AGENT=architect ACTION="<diagnostic>"`.

```bash
scripts/github.sh pr-merge "$REPO_PATH" "<your AI model noreply email>"
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder. The trailing `<your AI model noreply email>` argument is optional — `pr-merge` only uses it to exclude your own `Co-Authored-By` line from the generated body when `git.merge_body_mode` is `coauthors` and `git.omit_model_coauthor` is `true` (see `arcanum/_lib/merge_body.sh`). Passing it is harmless in every other mode.

Run cleanup (the script infers the branch name from the issue ID):

```bash
scripts/github.sh cleanup-branch "$REPO_PATH" <id>
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

Then follow [Release after merge](#release-after-merge).

Report `OUTCOME=merged RELEASED=<true|false>`. Done — stop here.

#### If CI `failed`

Read [handle_comment.md](handle_comment.md)'s **"Choosing the responsible agent(s)"** section and apply the same agent-selection approach to the failed check-run names. Before dispatching, run [handle_comment.md](handle_comment.md#spec-preflight-and-context)'s **"Spec preflight and context"** once for this round. Then dispatch the responsible specialist agent(s) (or yourself, as architect, if none seem responsible) in parallel with the instruction to investigate the CI failure, fix it, run the full dev cycle locally, and commit via `../../auto-fix-issue/scripts/commit_change.sh` (resolved relative to the `auto-fix-issue` skill folder). When `HUB` is non-empty, append the Spec context block to each instruction as that section describes, without the comment-precedence paragraph: a failed check-run has no owner request, so the `Spec over plan:` rule applies unchanged.

If the preflight or any agent's `spec scope divergence: …` report ends the round with `OUTCOME=spec-blocked REASON="<reason>"` (see that section), stop immediately and report that same outcome at the top level, with the reason verbatim.

If the preflight reports `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"`, or a dispatch is blocked (see [handle_comment.md](handle_comment.md)'s "Dispatching" → "If a dispatch is blocked"), stop immediately and report that same `OUTCOME=blocked AGENT=<agent-name> ACTION="<description>"` at the top level.

After all agents commit, go back to step 2 above (`wait_ci.sh`) to re-check.

#### If CI `stuck` or `timeout`

Reached from either CI wait: `wait_ci.sh` here, or `wait_ci_and_merge.sh` in "If pre-approved via shipit" below. `stuck` means a check-run needs action outside this pipeline; `timeout` means CI stayed undecided past the overall cap. Do not dispatch any agent, do not merge, and leave the PR open.

Resolve `<pr_number>` first:

```bash
scripts/github.sh pr-number "$REPO_PATH"
```

> Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

Stop processing this issue immediately and report `OUTCOME=ci-stuck PR_NUMBER=<pr_number> REASON=<stuck|timeout> CHECKS="<names>"` at the top level, where `REASON` is the script's first output line and `CHECKS` is the check-run names from the second line onwards, comma-separated (`CHECKS=""` if there are none).

### If pre-approved via shipit

Reached only from "Check for pre-approval" above, when `has-shipit-label` exits 0. Unlike the review-approved path above, the wait-then-merge call below is a single, distinctly-named Bash invocation (`wait_ci_and_merge.sh`) that Claude Code's own permission classifier can be allowlisted to run without confirmation — see `docs/agents/architecture/issue-tags.md`'s `shipit` paragraph and `arcanum/migrations/repos/0.16.0/001.sh`/`002.sh`/`003.sh` (the release that shipped them — no longer under `repos/next/`, which now holds unrelated, later migrations) for how that allowlist entry gets provisioned. It never touches `wait_ci.sh`/`scripts/github.sh pr-merge` directly, and the review-approved path above stays exactly as it was, still classifier-confirmed either way.

1. Remove planning artifacts and commit (never commit this by hand):

   ```bash
   scripts/cleanup_artifacts.sh "$REPO_PATH" <issue_file> <plan_dir> <id> "<your AI model name>" "<your AI model noreply email>"
   ```

   > Resolve `scripts/cleanup_artifacts.sh` relative to the `auto-fix-all` skill folder.

   `<issue_file>` and `<plan_dir>` are the same paths resolved by `../auto-plan-issue/scripts/resolve_plan_paths.sh "$REPO_PATH" docs/agents/issues docs/agents/plans <id>` (re-run it here, resolved relative to the `auto-plan-issue` skill folder, if you no longer have them at hand).
   Before step 2, run (resolve the path relative to this file's directory):

   ```bash
   ../../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-resolve-issue permission.allowlist
   ```

   On a non-zero exit, do not run step 2: relay the `DIAGNOSTIC=` lines (or the error) and stop, reporting `OUTCOME=blocked AGENT=architect ACTION="<diagnostic>"`.

2. Wait for CI, then merge if it passes — one combined call:

   ```bash
   scripts/wait_ci_and_merge.sh "$REPO_PATH" "<your AI model noreply email>"
   ```

   > Resolve `scripts/wait_ci_and_merge.sh` relative to the `auto-fix-all` skill folder. Same **NEVER use `ScheduleWakeup` or a self-waking loop** rule as `wait_ci.sh` above — call it directly and let it block, with `timeout: 600000` when invoking it via the Bash tool, and call it again inline on `pending`. The trailing `<your AI model noreply email>` argument is optional and passed straight through to `github.sh pr-merge` — see the note on that call above.

   The first output line is `passed`, `failed`, `stuck`, `pending`, or `timeout`. Only `passed` merges.

   First output line `passed`: the merge already happened internally (second line is the merged PR's URL) — nothing left to call. Run cleanup (the script infers the branch name from the issue ID):

   ```bash
   scripts/github.sh cleanup-branch "$REPO_PATH" <id>
   ```

   > Resolve `scripts/github.sh` relative to the `auto-fix-all` skill folder.

   Then follow [Release after merge](#release-after-merge).

   Report `OUTCOME=merged RELEASED=<true|false>`. Done — stop here.

   First output line `failed`: subsequent lines are the failed check-run names, CI never reached a merge attempt. Read [handle_comment.md](handle_comment.md)'s **"Choosing the responsible agent(s)"** section and apply the same agent-selection approach to the failed check-run names. Before dispatching, run [handle_comment.md](handle_comment.md#spec-preflight-and-context)'s **"Spec preflight and context"** once for this round. Then dispatch the responsible specialist agent(s) (or yourself, as architect, if none seem responsible) in parallel with the instruction to investigate the CI failure, fix it, run the full dev cycle locally, and commit via `../../auto-fix-issue/scripts/commit_change.sh` (resolved relative to the `auto-fix-issue` skill folder). When `HUB` is non-empty, append the Spec context block to each instruction as that section describes, without the comment-precedence paragraph: a failed check-run has no owner request, so the `Spec over plan:` rule applies unchanged. If the preflight or any agent's `spec scope divergence: …` report ends the round with `OUTCOME=spec-blocked REASON="<reason>"`, stop immediately and report that same outcome at the top level, with the reason verbatim. If the preflight reports `OUTCOME=blocked AGENT=architect ACTION="spec preflight failed: <error>"`, or a dispatch is blocked (see [handle_comment.md](handle_comment.md)'s "Dispatching" → "If a dispatch is blocked"), stop immediately and report that same `OUTCOME=blocked AGENT=<agent-name> ACTION="<description>"` at the top level. After all agents commit, go back to step 2 above (`wait_ci_and_merge.sh`, not `wait_ci.sh`) to re-check.

   First output line `pending`: CI is not decided yet and nothing was merged. Run step 2 above (`wait_ci_and_merge.sh`) again immediately, with the same arguments.

   First output line `stuck` or `timeout`: nothing was merged. Follow "If CI `stuck` or `timeout`" above and report that outcome.

### If `commented`

The lines after the first are the new comments, one per `---`-separated block — only comments from `<pr_owner>` are included. Each block starts with an `id: <node id>` line and a `url: <html url>` line, followed by the comment body. The underlying monitor script already added a `:eyes:` reaction to each of these comments and recorded them as `open`; it will swap that to `:+1:` and mark them `addressed` the next time it (re)starts — i.e. after you push the fixes below.

Read [handle_comment.md](handle_comment.md) and follow its instructions, carrying `REPO_PATH` forward unchanged, to dispatch each comment to the right agent(s) and apply the feedback. Some comments may be pure questions, replied to directly with no code change; others are actionable and result in a commit — see `handle_comment.md` for how it routes each.

If `handle_comment.md` reports `OUTCOME=blocked AGENT=<agent-name> ACTION="<description>"` or `OUTCOME=spec-blocked REASON="<reason>"` instead of completing normally, stop processing this issue immediately and report that same outcome at the top level, with the reason verbatim — do not return to "Monitor the PR". A `spec-blocked` outcome here comes from the batch's spec preflight or a `spec scope divergence:` report (see [handle_comment.md](handle_comment.md#spec-preflight-and-context)).

After all comments are handled, go back to "Monitor the PR" above (block on the monitor step again) to resume monitoring.

## Release after merge

Reached only from the merged paths above, right after `cleanup-branch`. It already releases the working tree to the configured safe branch itself, before deleting `issue-<id>`, so run no other release call here. Set `RELEASED` from the exit code of that `cleanup-branch` call:

- **Exits 0**: set `RELEASED=true`.
- **Exits non-zero**: set `RELEASED=false`. Typically it refused because tracked files are dirty, and nothing was deleted. Do not retry, stash, discard or `checkout -f`.

The release is best-effort and never changes the outcome from `merged`. This pipeline is run by top-level coordinators (`auto-resolve-issue`, `auto-fix-all`), so it releases here; the nested `auto-new-issue`, `auto-plan-issue` and `auto-fix-issue` runs inside it never release.
