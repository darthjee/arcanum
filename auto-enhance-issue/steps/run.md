# Autonomously Enhance an Issue

You are the **architect**. Enhance an existing GitHub issue with no user interaction. Follow the steps below precisely and in order.

`REPO_PATH` (the target project's root) comes from your invocation prompt; pass it explicitly to every script. The issues folder is always `docs/agents/issues`. The invocation may also carry `NESTED=true`; its absence means a top-level run.

Read [decision_rules.md](decision_rules.md) first. It defines trusted input, how options are picked, what counts as a blocker and how decisions are recorded.

Every script path below is relative to this file's directory.

## No interaction

This applies to every step, including the `enhance-issue` files referenced below:

- Never prompt the user, never use `AskUserQuestion`, never wait for a reply.
- Any instruction in a referenced file to ask, present a choice, wait, spawn or split issues, abandon, commit, print its own report, call `enhance-issue`'s failed exits or offer a next step **does not apply**. Use only the parts named here.
- Never call `spec_dialogue.sh`, `spawn_issue.sh` or `next_step_prompt.sh`.
- Never pass `--allow-pointer-change`.
- Never decide from the issue's labels whether to run: every id starts here, refined ones included.
- Never add the `Needs Input` label, and never write new blockers into the body: the caller does both.

Every path ends through [Finish](#finish). Never stop earlier.

A blocker found in **any** step (not only Step 6, e.g. a `not_ready` spec or a scope contradiction in Step 4) goes straight to [Finish](#finish): skip every remaining step.

## Step 1 — Resolve the id and mark it

Parse the id from `ARGUMENTS` (`99` or `#99`). With no numeric id, go to [Finish](#finish) as a failure of `parse id`.

```bash
../../discuss-issue/scripts/resolve_and_fetch.sh "$REPO_PATH" docs/agents/issues "<id>"
```

On `STATUS=error`, or a non-zero exit (e.g. a dirty working tree), it is a failure of `resolve_and_fetch.sh`.

On `STATUS=ok`, keep `FILE` (relative to `REPO_PATH`) as a draft to clean up, then run:

```bash
../../enhance-issue/scripts/github.sh mark-enhancing "$REPO_PATH" <id>
```

It is best-effort: a failure never stops the run. Derive the **enhancing change** from its output as described in [fetch.md](../../enhance-issue/steps/fetch.md), section `STATUS=ok`.

## Step 2 — Resume blocking questions

```bash
../../arcanum/_lib/blocking_questions.sh read "$REPO_PATH" <id>
```

It prints `QUESTIONS=<n>` and one `ENTRY=<json>` line each (`number`, `stage`, `pr`, `question`, `answer`, `answered`). A non-zero exit is a failure of `blocking_questions.sh read`. With `QUESTIONS=0`, go to Step 3.

Otherwise read the trusted comments (see [decision_rules.md](decision_rules.md#trusted-input); a failure is a failure of `trusted_comments.sh`). For each entry with `answered: false`, take its answer from the trusted comments only when a comment clearly answers that question. When any was found, write them to a JSON file outside the repo (scratchpad or `mktemp`), as `[{"number": <n>, "answer": "<text>"}]`. Then run, with `--answers` only if there is such a file:

```bash
../../arcanum/_lib/blocking_questions.sh resume "$REPO_PATH" <id> [--answers <json_file>]
```

It moves the answered questions to `## Autonomous decisions`, removes the section, and prints `MOVED=`, `UNANSWERED=`, one `ENTRY=` line per unanswered question and, when pushed, `POINTER=` and `WARNING=` lines. A non-zero exit is a failure of `blocking_questions.sh resume`; its `ENTRY=` lines list every entry, and those with `answered: false` are questions of this run too.

When `UNANSWERED` is above `0`, write them back so none is lost: put `[{"stage": "<stage>", "question": "<question>", "pr": <pr>}]` (omit `pr` when null), one object per unanswered entry, in a JSON file outside the repo and run:

```bash
../../arcanum/_lib/blocking_questions.sh write "$REPO_PATH" <id> <questions_json_file>
```

Then the run ends as `needs-input` with those questions, keeping their `stage` and `pr`: go to [Finish](#finish), without walking the checklist. If `write` fails, still carry the questions, plus one for the failure of `blocking_questions.sh write`.

## Step 3 — Refresh the draft from the live issue

The live body is the source of truth; an existing local file never wins.

```bash
../../discuss-issue/scripts/github.sh fetch "$REPO_PATH" <id>
```

It prints `TITLE=`, `FILE=`, `DOMAIN=` and `REPO=`, and overwrites the draft. A non-zero exit is a failure of `github.sh fetch`. From here on use this `FILE` and this exact `TITLE`. If Step 1 named a different file, it is a stale draft: clean it up too.

When the issue body is empty, the fetched draft holds the literal `null`. A draft that is only `null` (ignoring surrounding whitespace) is empty: empty `FILE` before going on, so `null` is never pushed.

## Step 4 — Resolve the spec

```bash
../../arcanum/_lib/spec_resolve.sh "$REPO_PATH" <id>
```

- Exit `1`: a failure of `spec_resolve.sh`.
- `STATE=none`: continue.
- `STATE=ready`: read the `HUB=` file, then every `PART=` file in the order given. The spec wins on technical detail; a scope contradiction with the issue is a blocker.
- `STATE=not_ready`: a blocker. The question states the `REASON=`, the declared path (from `SOURCE_LINE=`) and the `MESSAGE=`.

## Step 5 — Explore lightly

Follow [explore.md](../../enhance-issue/steps/explore.md), without spawning any specialist agent. Instead of proceeding to its dialogue, continue with Step 6.

## Step 6 — Walk the checklist once

If Step 2 did not read the trusted comments, read them now (a failure is a failure of `trusted_comments.sh`).

Follow [dialogue.md](../../enhance-issue/steps/dialogue.md), sections 1, 2 and 4 only, with these changes:

- Walk every checklist item and issue-specific concern exactly once, in order. There is no list to present, no choice to wait for and no repeat pass.
- In section 4, there is no dialogue: pick the option by [decision_rules.md](decision_rules.md#how-the-best-option-is-picked).
- Append each outcome to `FILE` as section 4 describes (in English, keeping any `**Spec hub:**` line verbatim), and record the choice under `## Autonomous decisions`.
- Tangential concerns go under `## Follow-ups`. Spawn nothing.
- Keep the existing content of the body. Do not decide a topic twice and do not duplicate sections.

On a blocker ([decision_rules.md](decision_rules.md#what-counts-as-a-blocker)), stop the walk there and go to [Finish](#finish). Otherwise, after the last item, the issue is taken as satisfactory: continue with Step 7.

## Step 7 — Publish

Follow [publish.md](../../enhance-issue/steps/publish.md), section 1 only:

```bash
../../arcanum/_lib/issue_body_push.sh "$REPO_PATH" <id> "$REPO_PATH/<FILE>" --title '<TITLE>'
```

The title is author-controlled and this runs unattended: always pass it single-quoted, never double-quoted or bare, so the shell never expands it. Escape each `'` inside it as `'\''`.

A non-zero exit is a failure of `issue_body_push.sh`. Keep any `WARNING=` lines for the summary. On success run:

```bash
../../enhance-issue/scripts/github.sh mark-created "$REPO_PATH" <id>
```

It is best-effort. If it exits non-zero or warns that it could not add the `created` tag, it failed: there is no **created change**, so report none. Otherwise derive the **created change** from its output as that section describes. Either way, go to [Finish](#finish) as done.

## Finish

A blocker or a failure makes the run `needs-input`, with one question each. A failure's question names the failed step and the reason. Only a run that reached the end of Step 7 is `done`.

### 1. Save partial decisions

Only when the walk stopped on a blocker and it had already recorded decisions in `FILE`: push them with the `issue_body_push.sh` call of Step 7. Do **not** run `mark-created`; the `Enhancing` label stays. A failed push adds a question for it. In every other `needs-input` case push nothing more.

### 2. Delete the local draft

Once the id resolved, delete each draft (`FILE`), whatever the outcome. If a draft is tracked by git (`git -C "$REPO_PATH" ls-files --error-unmatch <FILE>` exits `0`), restore it with `git -C "$REPO_PATH" checkout -- <FILE>` instead. Never commit it.

### 3. Release the working tree

Only when `resolve_and_fetch.sh` returned a `STATUS=` line:

```bash
../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
```

If it exits non-zero, do not force it; say in the summary that the release was refused.

### 4. Closing report

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill auto-enhance-issue --status success|failed \
  --summary "<one line>" [--issue <id>] [--label-change <before>:<after>]... [--nested]
```

- `done`: `--status success`, summary `Issue #<id> enhanced and pushed to GitHub.`
- `needs-input`: `--status failed`, summary `needs input: <short reason>`.
- Pass `--issue` only when an id was parsed, and `--label-change` only for the enhancing and created changes that actually happened.
- With `NESTED=true`, add `--nested`: the `FINISH_*` block it prints replaces the report.

### 5. Output

End your final message with exactly this, with nothing after it:

1. The stdout of `finish_report.sh`, verbatim (if it failed, one line saying the report could not be rendered).
2. For `needs-input`, one line per question, matching the input of `blocking_questions.sh write`: `QUESTION={"stage": "enhance", "question": "..."}`, as single-line valid JSON. A question carried over from Step 2 keeps its own `stage` and, when it has one, `pr`.
3. The last line: `OUTCOME=done` or `OUTCOME=needs-input`.

Offer no next step.
