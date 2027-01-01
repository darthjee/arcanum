# Discuss and Save Issue

This replaces the single "Did I comprehend the issue?" check from `new-issue` with an iterative dialogue loop that may spawn specialist agents before settling on a final issue file.

This skill only handles issues that come **pre-populated from GitHub** — there is no manual "describe the issue to me" flow and no "create a brand-new GitHub issue" flow. It always operates on a real, existing GitHub issue.

## 1. Get the starting content

By the time this step runs, [extract_id_and_name.md](extract_id_and_name.md) has already resolved the id and guaranteed `FILE` exists with content. Read it as the starting material.

### Resolve the spec

Right after reading `FILE` and before the evaluation below, follow [spec_dialogue.md](spec_dialogue.md) with `--context discuss`. That step owns the options and the menu; this skill only acts on what it hands back:

- **`ready`** (directly, or after `restore`, `fix`, `repoint` or `add_pointer`): read the `HUB=` file, then each `PART=` file in order, before evaluating. Relay any `WARNING=` lines. The spec wins on technical detail silently; a **scope** divergence between spec and issue (the spec requires work the issue excludes, or the issue asks for something the spec rules out) is raised as a clarifying question in step 4.
- **`none`**: continue unchanged.
- **`CHOICE=proceed`**: continue without the spec, and remember for this session that the user chose it (`SPEC_PROCEED`, see the plan-it path in step 8). Nothing is persisted.
- **`CHOICE=abort`** (including a dismissal, exit `130`): take the [declined exit](#abandoning-the-refinement-declined) below, with a summary naming the spec path.
- **`CHOICE=write`**: take the same declined exit, with a summary giving the exact `PATH=` the dialogue handed back and asking the user to write and commit the spec there, then re-run `/discuss-issue <id>`. This skill never writes the spec.
- **Exit `1`**: **fail with** `spec dialogue` (see [Failed exits](#failed-exits)).

Remember every `RESTORED=<path>` line the dialogue printed (`RESTORED_PATHS`): those files are written but **uncommitted**, and the planning handoff in step 8 carries them.

## 2. Initial evaluation

Based on the fetched/existing content, draft the section bodies (Description, Problem, Expected Behavior, Solution, Benefits — only the ones that are relevant) and render them to `FILE` by following [issue_template.md](issue_template.md). **Always write the file content in English**, translating if the fetched content was in another language.

If the fetched content has a `**Spec hub:**` line, keep it verbatim as the first line of the `<description_section>` argument, before `## Description`, so it lands on the first line after the H1. The push guard in "Push to GitHub" re-inserts a dropped pointer, but keeping it is expected.

## 3. Spawn specialist agents as needed

You (the architect) handle the issue evaluation yourself by default. Before drafting clarifying questions, consider whether deeper context would sharpen them. If the issue plausibly touches existing code, behavior, or constraints you cannot judge from the description alone, spawn specialist agents to investigate. This step is optional: skip it when the issue is simple enough that the description is already self-contained.

When investigation is warranted, prefer delegating to the target repo's own agents (set up via `init-claude`) over a generic one:

Before spawning any agent (`Explore` included), run (resolve the path relative to this file's directory):

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue subagent.dispatch
```

On a non-zero exit, spawn nothing: relay the `DIAGNOSTIC=` lines (or the error) and continue without the investigation.

1. Run `../scripts/list_agents.sh "$REPO_PATH"` (resolved relative to this file's directory; `$REPO_PATH` is already resolved at the top of [SKILL.md](../SKILL.md)) to list the repo's configured agents; the script takes `repo_path` explicitly as its first argument and resolves `.claude/agents` relative to it. Each line has the form `<name>|<description>`.
2. **No output** — the repo has no `.claude/agents/` set up. Fall back to today's behavior: spawn a generic `Explore` agent to locate relevant code paths.
3. **One or more lines** — detect a coordinator agent by description, reusing [`auto-plan-issue/steps/determine_agents.md`](../../auto-plan-issue/steps/determine_agents.md)'s "Exclude the coordinator" heuristic (description mentions things like "coordinator", "coordinates other agents", "spans more than one agent's scope").
   - **Coordinator found** — always delegate through it: `Agent(<coordinator-name>, ...)` with the exploration question; the coordinator decides whether to explore directly or fan out to its own specialists.
   - **No coordinator, but specialist agents exist** — match the issue's topic/paths against each specialist's documented `description` and spawn the matching specialist directly.
   - **No coordinator and no specialist agents remain** — fall back to a generic `Explore` agent.

Use any findings to inform the draft and the questions in the next step.

## 4. Generate clarifying questions

Based on the current draft and any agent findings, generate a short list of clarifying questions that would meaningfully change the issue file — scope boundaries, constraints, edge cases, intent behind ambiguous requests. Do not ask questions the draft already answers.

Always check one more thing before deciding there are no open questions: does this issue describe introducing a new **top-level (root) folder** in the repo? If so, the draft is not complete until an explicit owning agent is named — extend an existing agent's scope, assign a new specialist, or deliberately record `architect` for genuinely cross-cutting/root-level folders — never left unanswered because no specialist obviously fits. If the draft doesn't already answer this, add "which agent should own `<folder>`?" to the clarifying questions below, phrased to require naming one agent rather than a yes/no.

If there are no meaningful open questions, treat comprehension as already satisfied and skip directly to step 7 (the comprehension check) without presenting questions.

## 5. Present questions and wait

Show the questions to the user and wait for their response.

## 6. Update the draft

Incorporate the user's answers into the issue file (rewriting `FILE` in place, same rules as step 2). If the user's answer abandons the refinement instead, follow [Abandoning the refinement](#abandoning-the-refinement-declined) below.

If the dialogue surfaces something that deserves its own GitHub issue instead of folding into `FILE`, spin it off with `../../arcanum/_lib/spawn_issue.sh "$REPO_PATH" <id> "<title>" <body_file>` rather than drafting a file to commit directly. Whether to pass `--as-subissue` is a judgment call each time: pass it when the new issue is genuinely a piece of this issue's own work breakdown, omit it (the default — a comment-only cross-reference) when it's a tangential/independent concern.

Remember the `ID=` printed for every issue spawned with `--as-subissue`: each one is passed as `--sub-issue <new id>` to whichever closing report this run ends with (success, declined or failed), since the sub-issue exists regardless of how the run ends.

## 7. Comprehension confirmation

After updating the draft, summarize your current understanding in 2–3 sentences and ask:

```text
Did I comprehend the issue?
```

Wait for the user's free-form reply, then pass it, verbatim, to a script that deterministically resolves it to yes/no — do not judge the reply yourself:

```bash
../scripts/confirm.sh "<raw reply>"
```

> Resolve `../scripts/confirm.sh` relative to this file's directory.

- **Exit 1 (no)**: update the draft with whatever new information the reply contained, then go back to step 4 to see if new clarifying questions are warranted before asking "Did I comprehend the issue?" again. A "no" here is **not** a decline — it only means the draft needs more work.
- **Exit 0 (yes)**: proceed to "Push to GitHub" below, then to step 8.

### Abandoning the refinement (declined)

If, at any point in steps 5–7, the user explicitly abandons the refinement (e.g. "stop", "drop it", "never mind, leave the issue as is"), do not push anything and do not change any label. Release the working tree defensively:

```bash
../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

Then print the `declined` report (see [Closing report](#closing-report)) and end — no next-step offer:

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status declined --issue <id> \
  --summary "Refinement of issue #<id> abandoned by the user; nothing was pushed."
```

When the exit comes from the spec dialogue (`abort`, a dismissal or `write`), use a summary that names the spec path instead, for example `"Refinement of issue #<id> stopped: the declared spec at <path> is not ready; nothing was pushed."`, or, for `write`, one that gives the exact `PATH=` and asks the user to write and commit the spec there and re-run. Any `RESTORED=` files stay on disk uncommitted.

## Closing report

Every exit of this skill from here on — and the early exits above — ends with exactly one report printed by the shared script:

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status success|declined|failed \
  --summary "<one line>" --issue <id> [--sub-issue <id>]... [--label-change <before>:<after>]... [--merge "<block>"]
```

> Resolve `../../arcanum/_lib/finish_report.sh` relative to this file's directory.

- Relay its stdout **verbatim** as the last thing you print before any next-step offer. Never hand-format, extend, or paraphrase it.
- Pass only the links and label changes that actually happened.
- `declined` and `failed` reports are never followed by a next-step offer.
- If the script itself exits non-zero (usage error), tell the user in one line that the closing report could not be rendered, and end.

### Failed exits

Whenever a step below says "**fail with** `<step>`", stop the skill right there:

1. Release the working tree: `../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` (resolved relative to this file's directory).
2. Print the `failed` report, with a summary naming the failed step, and only what actually happened before the failure (e.g. `--label-change` for the refine swap only if the push already succeeded and `mark-refined` ran):

   ```bash
   ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status failed --issue <id> \
     --summary "<step> failed for issue #<id>: <short reason>." [--label-change <refine change>]
   ```

3. End — no next-step offer.

## Push to GitHub

Run:

```bash
../../arcanum/_lib/issue_body_push.sh "$REPO_PATH" <id> <issue_file_path> --title "<Title>"
```

If it exits non-zero (a refused pointer change, a failed fetch of the current body, or a failed push), **fail with** `Push to GitHub (update)` — nothing was pushed and no label change happened. Relay any `WARNING=` lines it printed to the user. Otherwise run:

```bash
../scripts/github.sh mark-refined "$REPO_PATH" <id>
```

> Resolve `../../arcanum/_lib/issue_body_push.sh` and `../scripts/github.sh` relative to this file's directory. `$REPO_PATH` (resolved once at the top of [SKILL.md](../SKILL.md)) is a required leading argument — the scripts resolve the GitHub domain and repository from it explicitly, rather than from ambient `git remote get-url origin`. `issue_body_push.sh` reads the body directly from the file, avoiding quoting issues with multi-line content, and guards the issue's `**Spec hub:**` pointer: it re-inserts a dropped pointer and refuses a changed one. `mark-refined` adds the `Refined` label and removes `Created`/`Idea`/`Writting`, if present — best-effort, it never blocks this step and is never a failure.

Derive the **refine change** from `mark-refined`'s output:

- `created:refined` if it printed `Removed tag 'created'`;
- `idea:refined` if it printed `Removed tag 'idea'`;
- `writting:refined` if it printed `Removed tag 'writting'`;
- `:refined` otherwise.

## 8. Next step: planning

Only reached right after a successful push above. Offer planning through the shared `/dev/tty` prompt, falling back to a structured `AskUserQuestion` when no TTY is available (TTY-first with `AskUserQuestion` fallback) — never a free-text chat yes/no:

Before the offer, run:

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue user.choice
```

On a non-zero exit, do not offer: relay the `DIAGNOSTIC=` lines (or the error) and take the push-only path; in its step 3, print "Next step: `/auto-plan-issue <id>` (run it manually)" and end.

```bash
../../arcanum/_lib/next_step_prompt.sh --repo "$REPO_PATH" --command "/auto-plan-issue <id>" --auto-key discuss-issue
```

> Resolve `../../arcanum/_lib/next_step_prompt.sh` relative to this file's directory. It prints `CHOICE=yes` / `CHOICE=no` (exit 0) — with `--auto-key` and `next_step.auto.<skill>` set to `true`, `CHOICE=yes` followed by `AUTO=true` (followed by `CLEAR=true` when `next_step.clear.<skill>` is also `true`) (exit 0, no prompt, an `auto-continuing: ...` notice on stderr) — `CHOICE=chat` + `CHAT_CONTEXT=next_step` (exit 3), `FALLBACK=chat` + one `COMMAND=<cmd>` line per `--command`, in order (exit 4, no TTY available), or nothing with an error on stderr (exit 1, prompt failed). The full contract lives in [Next-step offer](../../docs/agents/architecture/skill-finish.md#next-step-offer-interactive-skills).

On **exit 4** (`FALLBACK=chat`, no TTY), ask once with `AskUserQuestion` before picking a path below — the question names the exact command from the `COMMAND=` line, with options **Yes** (plan it now), **No**, **Chat** — and treat the answer as the matching choice: Yes → `CHOICE=yes` (plan it), No → `CHOICE=no` (push only), Chat → `CHOICE=chat` (push only). A free-text "Other" answer → `CHOICE=chat`, with the text as context; a dismissed or rejected question → `CHOICE=no`. If `AskUserQuestion` is unavailable (headless, tool denied), take the push-only path and, in step 3, print "Next step: `/auto-plan-issue <id>` (run it manually)" and end.

On **`CHOICE=yes` with `AUTO=true`** (`next_step.auto.discuss-issue` is `true`), relay the `auto-continuing: ...` stderr notice line to the user, then take the plan-it path exactly as on `CHOICE=yes`.

On **`CHOICE=yes` with `AUTO=true` and `CLEAR=true`** (`next_step.clear.discuss-issue` is also `true`), relay the notice the same way, then take the [hand-off path](#choiceyes-with-cleartrue--hand-off-planning) below instead of the plan-it path. **Exception**: when the user chose `proceed` in [Resolve the spec](#resolve-the-spec), or the dialogue restored files (`RESTORED_PATHS` is not empty), take the plan-it path instead and say in one line that "proceed without the spec" (or the restored, uncommitted spec files) cannot survive a context clear.

### `CHOICE=no`, `CHOICE=chat` (exit 3, or mapped from exit 4), or exit 1 — push only

The issue is already pushed; no branch or plan is created.

1. Release the working tree back to the configured safe branch (defensive no-op — this path never touches `issue-<id>`):

   ```bash
   ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
   ```

2. Print the push-only `success` report and relay it verbatim:

   ```bash
   ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status success --issue <id> \
     --summary "Issue #<id> refined and pushed to GitHub." --label-change <refine change>
   ```

   If `RESTORED_PATHS` is not empty, the summary also says that those restored spec files are uncommitted and must be committed by the user.

3. Then, depending on the prompt result:
   - **`CHOICE=no`**: end.
   - **exit 1**: say in one line that the next-step prompt failed: <stderr>, then end.
   - **exit 4 with `AskUserQuestion` unavailable**: print "Next step: `/auto-plan-issue <id>` (run it manually)", then end.
   - **`CHOICE=chat`**: return to the conversation. Do not plan unless the user asks for it in chat.

Do not show a second offer on this path.

### `CHOICE=yes` with `CLEAR=true` — hand off planning

Planning runs as a **top-level** `/auto-plan-issue <id>` from a cleared context, not nested here.

1. Run steps 1–2 of the plan-it path below unchanged — `checkout_from_main.sh` (including its `STATUS=conflict` handling) and then `commit_issue.sh` — with the same **fail with** rules. The issue file is now committed and pushed on `issue-<id>`.
2. Do **not** run the nested plan, the plan push, `mark-ready` or `checkout_safe_branch.sh`: stay on `issue-<id>`, so the top-level `auto-plan-issue`'s `auto_next.sh` branch check passes.
3. Print the push-only `success` report and relay it verbatim:

   ```bash
   ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status success --issue <id> \
     --summary "Issue #<id> refined and pushed to GitHub; planning hands off to /auto-plan-issue <id>." \
     --label-change <refine change>
   ```

   Before step 4, run:

   ```bash
   ../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue context.restart context.reset
   ```

   On a non-zero exit, do not hand off: relay the `DIAGNOSTIC=` lines (or the error) and go to level 3 (in place).

4. Hand off `/auto-plan-issue <id>` per [Clearing](../../docs/agents/architecture/skill-finish.md#clearing) applying its levels in order: level 1 (the mod's `handoff` tool, if listed); after any level-1 error other than `a handoff is already pending`, or with no tool listed, level 2 (`ScheduleWakeup`, loaded via `ToolSearch` if deferred); level 3 (in place) only if level 2 is unavailable or fails. At level 3 (in place), invoke `/auto-plan-issue <id>` inline as a **chained** top-level run — no `NESTED=true`, not the nested plan-it path — so every level runs the same command.

Do not show a second offer on this path: the top-level `auto-plan-issue` makes its own chaining decision.

The top-level `auto-plan-issue` now owns the plan push, the `Refined` to `Ready` swap and, when it does not chain, the release to the safe branch. Nothing more is needed here.

### `CHOICE=yes` (with or without `AUTO=true` but without `CLEAR=true`, or mapped from exit 4) — plan it

1. Run `../../auto-fix-all/scripts/checkout_from_main.sh "$REPO_PATH" <id>` — a cross-skill reference to the same reuse-and-merge branch bootstrap script `auto-fix-all` uses (resolved relative to this file's directory: `../../auto-fix-all/scripts/checkout_from_main.sh`). It fetches `origin`, reuses branch `issue-<id>` merged up to date with `origin/main` if it already exists locally or remotely, or creates it fresh from `origin/main` otherwise. If it exits non-zero, **fail with** `checkout_from_main.sh` (passing the refine change). Otherwise parse `STATUS` from its output.
   - **`STATUS=conflict`**: apply the same responsible-agent-selection approach as [`auto-resolve-issue/steps/handle_comment.md`](../../auto-resolve-issue/steps/handle_comment.md)'s "Choosing the responsible agent(s)" section, treating each conflicted path it printed like a failed check-run name — dispatch the responsible specialist(s) (or resolve it yourself, as architect, if none seem responsible) to fix the conflict, then run `git -C "$REPO_PATH" add` on the resolved paths and `git -C "$REPO_PATH" commit` with no message argument (the merge-commit message `git merge --no-edit` already prepared is reused as-is) — never bare `git add`/`git commit`, which would operate against the Bash tool's ambient cwd instead of the target repo. No user interaction. If the conflict cannot be resolved, **fail with** `checkout_from_main.sh (merge conflict)`.
   - **`STATUS=ok`**: continue directly.
2. Run `../../auto-new-issue/scripts/commit_issue.sh "$REPO_PATH" <issue_file_path> <id> "<your AI model name>" "<your AI model noreply email>"` — a cross-skill reference to the same script `auto-new-issue` uses (resolved relative to this file's directory: `../../auto-new-issue/scripts/commit_issue.sh`). This commits the already-drafted issue file into the branch and pushes it. If it fails, **fail with** `commit_issue.sh`.
3. As the architect, read [../../auto-plan-issue/steps/run.md](../../auto-plan-issue/steps/run.md) and follow all its steps for `<id>` directly, carrying `REPO_PATH` forward unchanged, with `NESTED=true` — and with `SPEC_PROCEED=true` when the user chose `proceed` in [Resolve the spec](#resolve-the-spec), and with `RESTORED_PATHS` set to the remembered `RESTORED=` paths when files were restored (its Step 5 passes each one to `commit_plan.sh` as `--extra-path`, so they land in the plan commit) — do not spawn a separate `Agent(architect)` for this, per this repo's convention for nested skill invocation (see [Agent Roster and Architect Delegation](../../docs/agents/architecture/agent-roster-and-delegation.md)). Its own Step 5 commits the plan locally but does not push.
   - If the nested run hands back a `FINISH_*` block, keep it verbatim as `<plan block>` for the merge below. If it hands back none, there is nothing to merge.
   - If the nested run fails — or its block has `FINISH_STATUS=failed` (or `declined`) — **fail with** `auto-plan-issue`, reporting the failure as this skill's own `failed` status. Never merge a failed block into a `success` report.
4. Run `git -C "$REPO_PATH" push` to push the plan commit too — never a bare `git push`, for the same ambient-cwd reason as above. If it fails, **fail with** `plan push`.
5. Run `../scripts/github.sh mark-ready "$REPO_PATH" <id>` (resolved relative to this file's directory) to swap the `Refined` label for `Ready`, now that the issue + plan are committed and pushed — this is the point where the issue is actually ready for `auto-fix-all`/`auto-fix-issue` to pick up. Best-effort: a failure here is not a skill failure (omit the `refined:ready` label change from the report in that case).
6. Release the working tree back to the configured safe branch — this is the one real release among the three skills' closing checkout points: this path is the only one that actually leaves the working tree checked out on `issue-<id>` (via `checkout_from_main.sh` in step 1 above), so this call is what hands the branch back for other agents sharing the same `.git` to pick up:

   ```bash
   ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
   ```

   > Resolve `../../arcanum/_lib/checkout_safe_branch.sh` relative to this file's directory.

7. Print the merged `success` report and relay it verbatim (`--merge` only if step 3 returned a block):

   ```bash
   ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill discuss-issue --status success --issue <id> \
     --summary "Issue #<id> refined, planned, and pushed." \
     --label-change <refine change> --label-change refined:ready [--merge "<plan block>"]
   ```

8. Offer implementation:

   First run:

   ```bash
   ../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue user.choice
   ```

   On a non-zero exit, do not offer: relay the `DIAGNOSTIC=` lines (or the error) and print "Next step: `/loop /auto-resolve-issue <id>` (run it manually)" and end.

   ```bash
   ../../arcanum/_lib/next_step_prompt.sh --repo "$REPO_PATH" --command "/loop /auto-resolve-issue <id>" --auto-key auto-plan-issue
   ```

   > Same output contract as the first offer above. The `next_step.auto.auto-plan-issue` key names the step that just finished (a plan exists), so it gates this offer.

   Before invoking `/loop` on any branch below, run:

   ```bash
   ../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue unattended.loop
   ```

   On a non-zero exit, do not invoke it: relay the `DIAGNOSTIC=` lines (or the error) and print "Next step: `/loop /auto-resolve-issue <id>` (run it manually)" and end.

   Before a `CLEAR=true` hand-off below, run:

   ```bash
   ../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue context.restart context.reset
   ```

   On a non-zero exit, do not hand off: relay the `DIAGNOSTIC=` lines (or the error) and go to level 3 (in place).

   - **`CHOICE=yes`**: invoke `/loop /auto-resolve-issue <id>` inline, in the same session, through the `loop` skill (`Skill(loop, "/auto-resolve-issue <id>")`), as a **chained** top-level run — no `NESTED=true`. It prints its own report and next step.
   - **`CHOICE=yes` with `AUTO=true`**: relay the `auto-continuing: ...` stderr notice line to the user, then proceed exactly as on `CHOICE=yes` (a chained top-level run, never `NESTED=true`).
   - **`CHOICE=yes` with `AUTO=true` and `CLEAR=true`**: after relaying the notice, hand off `/loop /auto-resolve-issue <id>` per [Clearing](../../docs/agents/architecture/skill-finish.md#clearing) applying its levels in order: level 1 (the mod's `handoff` tool, if listed); after any level-1 error other than `a handoff is already pending`, or with no tool listed, level 2 (`ScheduleWakeup`, loaded via `ToolSearch` if deferred); level 3 (in place) only if level 2 is unavailable or fails instead of invoking it inline. The working tree was already released in step 6, so nothing else changes.
   - **`CHOICE=no`**: end.
   - **`CHOICE=chat`** (exit 3): return to the conversation. Do not run `/loop /auto-resolve-issue <id>` unless the user asks for it in chat.
   - **exit 1**: say in one line that the next-step prompt failed: <stderr>, then end.
   - **exit 4** (`FALLBACK=chat`, no TTY): ask once with `AskUserQuestion` — the question names the exact command from the `COMMAND=` line(s), with options **Yes** (run it now), **No**, **Chat** — then follow the matching branch above: Yes → `CHOICE=yes`, No → `CHOICE=no`, Chat → `CHOICE=chat`. A free-text "Other" answer → `CHOICE=chat`, with the text as context; a dismissed or rejected question → `CHOICE=no`. If `AskUserQuestion` is unavailable (headless, tool denied), print "Next step: `<cmd>` (run it manually)" for each command and end.

   Ask at most once: never re-ask after the user has answered (on the TTY or through `AskUserQuestion`), never ask with a free-text chat yes/no, and never change the command that was shown.
