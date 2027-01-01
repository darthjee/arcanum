# Run the Stages for One Queued Id

Read by the `auto-fix-all` coordinator after the Epic and blockers checks of [Step 2](../SKILL.md#step-2--process-the-next-issue), for the id `<id>`. It asks which phase the issue is in and runs only what is left of enhance, discuss and the per-issue pipeline, one `architect` spawn each. Each stage advances without a check-in: no config decides whether to advance, and `clear_context` acts between ids only.

Every script path below is relative to this file's directory. Pass `REPO_PATH` to every script and spawn.

## 1. In-progress skip

An issue whose PR is being monitored must not be rewritten or relabelled. When **all** of these hold, go straight to [Spawn the pipeline](#8-pipeline), **without** `REFRESH_ISSUE=true`, and skip everything in between:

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

## 4. Resume phase

```bash
../scripts/resume_step.sh "$REPO_PATH" <id>
```

It prints one `START=` line. Relay any warning it writes to stderr. A non-zero exit, or no `START=` line, counts as `START=enhance`. Never read the issue's labels to choose or check the stage.

| `START` | Run |
| --- | --- |
| `enhance` | [Enhance](#6-enhance), [discuss](#7-discuss), then the [pipeline](#8-pipeline) |
| `discuss` | [Discuss](#7-discuss), then the [pipeline](#8-pipeline) |
| `plan`, `implement` or `monitor` | [Resume blocking questions](#5-resume-blocking-questions), then the [pipeline](#8-pipeline) |

## 5. Resume blocking questions

Only for `START=plan`, `implement` or `monitor`: enhance and discuss, which would resume the questions, are skipped. Do this before spawning the pipeline.

```bash
../../arcanum/_lib/blocking_questions.sh read "$REPO_PATH" <id>
```

With `QUESTIONS=0`, go to the [pipeline](#8-pipeline). With `QUESTIONS` above `0`, follow the answer rules of [Step 2 of `auto-enhance-issue`](../../auto-enhance-issue/steps/run.md#step-2--resume-blocking-questions): each answer is the `Answer:` line or, when that is empty, a trusted comment (`trusted_comments.sh`, as in [Reimplement](#3-reimplement)) that clearly answers that question. Take only the answer rules from that step: what to do afterwards is defined here. Write the answers found in comments, if any, as `[{"number": <n>, "answer": "<text>"}]` to a JSON file outside the repo, then run, with `--answers` only if there is such a file:

```bash
../../arcanum/_lib/blocking_questions.sh resume "$REPO_PATH" <id> [--answers <json_file>]
```

- **Exit 0, `UNANSWERED=0`**: go to the [pipeline](#8-pipeline).
- **Exit 0, `UNANSWERED` above `0`**: go to the [flag procedure](flag_needs_input.md) with the unanswered `ENTRY=` lines, keeping each `stage` and `pr`. Do not spawn the pipeline. `resume` has already removed the section, and the procedure's write restores it.
- **`read`, `trusted_comments.sh` or `resume` exits non-zero**: nothing was removed, so the section, with any answers in it, is still in the body. Go to the [flag procedure](flag_needs_input.md), skipping its write (step 1 of its procedure), with the failed script as the reason. Do not spawn the pipeline.

## Before every spawn

Before each spawn in sections 6 to 8, run:

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" auto-fix-all subagent.dispatch
```

On a non-zero exit, do not spawn: relay the `DIAGNOSTIC=` lines (or the error) and treat it as a denied stage dispatch (see [Stage outcomes](#stage-outcomes)).

## 6. Enhance

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-enhance-issue` skill folder) and follow it. ARGUMENTS: `<id>` REPO_PATH: `<resolved_path>` NESTED=true")

## 7. Discuss

Directly for `START=discuss`; otherwise only after enhance ends `OUTCOME=done`:

> Agent(subagent_type: "architect", prompt: "Read steps/run.md (resolved relative to the `auto-discuss-issue` skill folder) and follow it. ARGUMENTS: `<id>` REPO_PATH: `<resolved_path>` NESTED=true")

## 8. Pipeline

Only after discuss ends `OUTCOME=done`, after [Resume blocking questions](#5-resume-blocking-questions) for `START=plan`, `implement` or `monitor`, or directly from the in-progress skip:

> Agent(subagent_type: "architect", prompt: "Read steps/process_one_issue.md (resolved relative to the `auto-resolve-issue` skill folder) and follow it for issue `<id>`. REPO_PATH: `<resolved_path>`. REFRESH_ISSUE=true. Report OUTCOME=merged RELEASED=`<true|false>`, OUTCOME=closed PR_NUMBER=`<n>`, OUTCOME=blocked AGENT=`<agent-name>` ACTION=`<description>`, OUTCOME=spec-blocked REASON=`\"<FINISH_SUMMARY>\"`, OUTCOME=pending PR_NUMBER=`<n>`, or OUTCOME=ci-stuck PR_NUMBER=`<n>` REASON=`<stuck|timeout>` CHECKS=`\"<comma-separated names>\"`.")

From the in-progress skip, drop the `REFRESH_ISSUE=true.` sentence.

Then parse `OUTCOME` from the report and continue with [Step 3](../SKILL.md#step-3--react-to-the-outcome).

## Stage outcomes

- A stage (enhance or discuss) ending `OUTCOME=needs-input` goes to the [flag procedure](flag_needs_input.md) with its `QUESTION=` lines. Do not run the later stages.
- A denied stage dispatch, or a report with no `OUTCOME=` line, goes to the [flag procedure](flag_needs_input.md) with stage `dispatch-blocked`, and a question naming the stage.
