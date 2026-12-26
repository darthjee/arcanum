# Run the Stages for One Queued Id

Read by the `auto-fix-all` coordinator after the Epic and blockers checks of [Step 2](../SKILL.md#step-2--process-the-next-issue), for the id `<id>`. It runs enhance, then discuss, then the per-issue pipeline, one `architect` spawn each. Each stage advances without a check-in: no config decides whether to advance, and `clear_context` acts between ids only.

Every script path below is relative to this file's directory. Pass `REPO_PATH` to every script and spawn.

## 1. In-progress skip

An issue whose PR is being monitored must not be rewritten or relabelled. When **all** of these hold, go straight to [Spawn the pipeline](#6-pipeline), **without** `REFRESH_ISSUE=true`, and skip everything in between:

- the current branch (`git -C "$REPO_PATH" branch --show-current`) is `issue-<id>`;
- both of these succeed, whatever the PR state:

  ```bash
  ../scripts/github.sh pr-number "$REPO_PATH"
  ../scripts/github.sh pr-state "$REPO_PATH"
  ```

- this prints `QUESTIONS=0`:

  ```bash
  ../../arcanum/_lib/blocking_questions.sh read "$REPO_PATH" <id>
  ```

## 2. Dirty tree

```bash
git -C "$REPO_PATH" status --porcelain --untracked-files=no
```

If it prints anything, say that the working tree has uncommitted changes to tracked files (include the output), and stop the loop: do not pop the id, flag nothing, call no `ScheduleWakeup` and do no handoff.

## 3. Reimplement

```bash
../../arcanum/_lib/blocking_questions.sh read "$REPO_PATH" <id>
```

It prints `QUESTIONS=<n>` and one `ENTRY=<json>` line each (`number`, `stage`, `pr`, `question`, `answer`, `answered`). Only for an entry with stage `pr-closed`, take the answer from its `answer` field (the `Answer:` line) or, when that is empty, from the trusted comments:

```bash
../../arcanum/_lib/trusted_comments.sh "$REPO_PATH" <id>
```

Never read issue comments any other way. Only when the answer clearly says to reimplement, discard the rejected branch:

```bash
../scripts/github.sh cleanup-branch "$REPO_PATH" <id>
```

If it exits non-zero, relay its stderr and stop the loop without popping the id: no `ScheduleWakeup` and no handoff. In every other case, continue.

## 4. Enhance

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-enhance-issue` skill folder) and follow it. ARGUMENTS: `<id>` REPO_PATH: `<resolved_path>` NESTED=true")

## 5. Discuss

Only after enhance ends `OUTCOME=done`:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-discuss-issue` skill folder) and follow it. ARGUMENTS: `<id>` REPO_PATH: `<resolved_path>` NESTED=true")

## 6. Pipeline

Only after discuss ends `OUTCOME=done`, or directly from the in-progress skip:

> Agent(subagent_type: "architect", prompt: "Read steps/process_one_issue.md (resolved relative to the `auto-resolve-issue` skill folder) and follow it for issue `<id>`. REPO_PATH: `<resolved_path>`. REFRESH_ISSUE=true. Report OUTCOME=merged RELEASED=`<true|false>`, OUTCOME=closed PR_NUMBER=`<n>`, OUTCOME=blocked AGENT=`<agent-name>` ACTION=`<description>`, OUTCOME=spec-blocked REASON=`\"<FINISH_SUMMARY>\"`, OUTCOME=pending PR_NUMBER=`<n>`, or OUTCOME=ci-stuck PR_NUMBER=`<n>` REASON=`<stuck|timeout>` CHECKS=`\"<comma-separated names>\"`.")

From the in-progress skip, drop the `REFRESH_ISSUE=true.` sentence.

Then parse `OUTCOME` from the report and continue with [Step 3](../SKILL.md#step-3--react-to-the-outcome).

## Stage outcomes

- A stage (enhance or discuss) ending `OUTCOME=needs-input` goes to the [flag procedure](flag_needs_input.md) with its `QUESTION=` lines. Do not run the later stages.
- A denied stage dispatch, or a report with no `OUTCOME=` line, goes to the [flag procedure](flag_needs_input.md) with stage `dispatch-blocked`, and a question naming the stage.
