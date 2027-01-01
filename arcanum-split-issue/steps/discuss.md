# Topic-Driven Discussion and Publish the Parent Draft

## 1. Read the project's usual splitting concerns

Read `docs/agents/arcanum-split-issue.md` in the target repo, if it exists. Degrade gracefully if it's missing — proceed with only the issue-derived concerns below, exactly like `enhance-issue` does when `docs/agents/issue-enhancement.md` is missing.

## 1b. Detect the split mode

Before any flow question, detect the split mode from the live issue. There is no flag, and the detection is a script: never read the issue's labels or pointer yourself to decide the mode, and never read or write `docs/agents/issues/<id>.split.json`.

```bash
../scripts/spec_split_mode.sh "$REPO_PATH" <id> detect
```

> Resolve `../scripts/spec_split_mode.sh` relative to this file's directory. Prints `MODE=normal|normal_pointer|spec_driven|anomaly`, `HUB=<path or empty>` and, only when an earlier run recorded Flow A or Flow B but the issue now carries a pointer, `OVERRIDE=<recorded flow>` (exit 0). For `normal_pointer` and `spec_driven` it records the mode (flow `none`) in the split manifest. On exit 1 it prints `STATUS=failed` and `ERROR=<reason>`.

On exit 1, **fail with** `Spec split mode` (see [push.md](push.md#failed-exits)), passing no `--sub-issue` and `--label-change <planning change>` if [fetch.md](fetch.md) derived one.

If `OVERRIDE=` is printed, tell the user in one line that the flow recorded by the earlier run (`<OVERRIDE>`) is overridden, because the issue now carries a spec pointer and so the split is Flow C.

Branch on `MODE=`:

- **`normal`:** continue to [step 2](#2-decide-the-spec-flow-and-the-hub-path) unchanged.
- **`normal_pointer`:** the issue carries a spec pointer but is not an implementation-split issue. Print one line saying so: the split is Flow C, and every sub-issue gets that pointer. Skip all of step 2 (2.1 to 2.4): the flow is already recorded, and no flow question or hub question is asked. Continue with [step 3](#3-discuss). [split.md](split.md) handles the pointer copy.
- **`spec_driven`:** print the mode notice `spec-driven mode: source of truth is <HUB>`, then follow [spec_driven.md](spec_driven.md) **instead of** the rest of this file. Do not run steps 2 to 4 below.
- **`anomaly`:** the issue carries the implementation-split label but no spec pointer. Never fall back silently: run the shared dialogue with the split context.

  First run (resolve the path relative to this file's directory):

  ```bash
  ../../arcanum/_lib/capability_check.sh "$REPO_PATH" arcanum-split-issue user.choice
  ```

  On a non-zero exit, do not run the dialogue: relay the `DIAGNOSTIC=` lines (or the error) and handle it as **Exit 1** below.

  ```bash
  ../../arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <id> --context split --implementation-split
  ```

  > Resolve `../../arcanum/_lib/spec_dialogue.sh` relative to this file's directory. Its options, menu and actions come only from the script's output; see [spec_dialogue.md](../../discuss-issue/steps/spec_dialogue.md) for the caller side of every exit.

  Handle each exit:

  - **Exit 0, add the pointer done** (the output carries `CHOICE=add_pointer`, or a post-action `STATE=`): run `detect` again and branch on the new `MODE=`.
  - **Exit 0, `CHOICE=normal_split`:** record the choice, then continue as `normal`:

    ```bash
    ../scripts/spec_split_mode.sh "$REPO_PATH" <id> set normal
    ```

    > Prints `MODE=normal` (exit 0). It removes any recorded manifest.
  - **Exit 0, `CHOICE=abort`, or exit 130 (dismissal):** the user declined. A dismissal never proceeds. Release the working tree and print the `declined` report (relayed verbatim, see [push.md](push.md#closing-report)), then end with no next-step offer:

    ```bash
    ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
    ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status declined --issue <id> \
      --summary "Split of issue #<id> declined: implementation-split label without a spec pointer." [--label-change <planning change>]
    ```

    > Resolve both scripts relative to this file's directory. No sub-issue was created, so pass no `--sub-issue`.
  - **Exit 3 (`CHOICE=chat`) or exit 2 (`REJECTED=`):** handle as [spec_dialogue.md](../../discuss-issue/steps/spec_dialogue.md) says, and re-invoke the script with the matching action flag. Never carry out the add-pointer by hand.
  - **Exit 4 (`FALLBACK=chat`, no TTY):** show the `MESSAGE=` lines, then ask once with `AskUserQuestion`, built **only** from the `OPTION=` lines, in the order given. Map each choice id one-to-one to its label (`add_pointer` to "Add the pointer", `normal_split` to "Run a normal split instead", `abort` to "Abort", `chat` to "Chat"). Do not add, drop or reorder options. Handle the answer as in the exits above: `add_pointer` asks for the hub path, then re-invokes with `--add-pointer-path <p>`; a dismissed question counts as `abort`.
  - **Exit 1:** **fail with** `Spec dialogue` (see [push.md](push.md#failed-exits)), passing no `--sub-issue` and `--label-change <planning change>` if [fetch.md](fetch.md) derived one.

## 2. Decide the spec flow and the hub path

> Skipped when step 1b printed `MODE=normal_pointer` or `MODE=spec_driven`: both are implicitly Flow C and already recorded.

Before the discussion starts, decide which spec flow this split follows. Every call below goes through a script: never read or write `docs/agents/issues/<id>.split.json` yourself, and never decide the config, the pointer text, the ordering or the edges in prose.

The flows are:

- `specs-first` ("Flow A: specs first, implementation in a later split"): generation, enhancement x N (N >= 0), implementation-split, fold.
- `specs-inline` ("Flow B: specs and implementation issues now"): generation, enhancement x N (N >= 0), implementation x N (N >= 1), fold.
- `none` ("Flow C: no spec (today's split)"): the split as it has always been, with none of the spec-flow steps below.

### 2.1 Resume check

```bash
../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --recorded
```

> Resolve `../scripts/spec_flow_prompt.sh` relative to this file's directory. Prints `FLOW=<flow or empty>` and `HUB=<path or empty>` (exit 0). It never prompts and never reads config.

If `FLOW=` is non-empty, a flow was already recorded by an earlier run: use it (and `HUB=`, if set), do not ask again, and skip to [2.4](#24-hub-path-flow-a-or-flow-b-only).

### 2.2 Checklist guidance

Show in chat any flow guidance from `docs/agents/arcanum-split-issue.md` (read in step 1) **before** the prompt.

### 2.3 Ask the flow question

First run (resolve the path relative to this file's directory):

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" arcanum-split-issue user.choice
```

On a non-zero exit, do not ask the flow question: relay the `DIAGNOSTIC=` lines (or the error) and handle it as **Exit 1** below.

```bash
../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id>
```

> Prints `FLOW=<flow>` and `SOURCE=prompt|local|repo|global|default` (exit 0), `CHOICE=chat` (exit 3), `FALLBACK=chat` + `DEFAULT=<flow>` + one `OPTION=<choice>` line per option (exit 4, no TTY), an error on stderr (exit 1), or nothing (exit 130). The flow is recorded on exit 0.

Handle each exit:

- **Exit 0:** take `FLOW=`. If `SOURCE` is not `prompt`, the question was skipped by config: print one line naming the applied flow and where it came from, for example "Spec flow: `none` (from repo config)". The flow is already recorded.
- **Exit 3 (`CHOICE=chat`):** the flow becomes a topic of the dialogue. Once the user and you agree on it, record it with `../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --set <flow>` (prints `FLOW=<flow>`, exit 0; an invalid value exits 2 with the reason on stderr).
- **Exit 4 (`FALLBACK=chat`, no TTY):** ask once with `AskUserQuestion`, built **only** from the `OPTION=` lines, in the order given. They are choice ids: map each one-to-one to its label (`specs-first` to "Flow A: specs first, implementation in a later split", `specs-inline` to "Flow B: specs and implementation issues now", `none` to "Flow C: no spec (today's split)", `chat` to "Chat") and mark the `DEFAULT=` option as the default. Do not add, drop or reorder options.
  - A flow answer: record it with `--set <flow>`.
  - Chat, or a free-text "Other": treat it as exit 3.
  - A dismissed question: treat it as exit 130.
  - `AskUserQuestion` unavailable (headless, tool denied): agree the flow in chat, then record it with `--set <flow>`.
- **Exit 1:** **fail with** `Spec flow question` (see [push.md](push.md#failed-exits)), passing no `--sub-issue` and `--label-change <planning change>` if [fetch.md](fetch.md) derived one. There is no silent default.
- **Exit 130 (dismissal):** the user declined. A dismissal never applies the default. Release the working tree and print the `declined` report (relayed verbatim, see [push.md](push.md#closing-report)), then end with no next-step offer:

  ```bash
  ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
  ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status declined --issue <id> \
    --summary "Split of issue #<id> declined at the spec-flow question." [--label-change <planning change>]
  ```

  > Resolve both scripts relative to this file's directory. No sub-issue was created, so pass no `--sub-issue`.

If the decided flow is `none` (Flow C), skip [2.4](#24-hub-path-flow-a-or-flow-b-only) and continue to the discussion below unchanged: no hub topic, no draft types.

### 2.4 Hub path (Flow A or Flow B only)

Right after the flow is decided, agree the hub path as a topic of the dialogue:

1. Get the proposed default:

   ```bash
   ../scripts/spec_flow_draft.sh "$REPO_PATH" <id> suggest-hub "<parent title>"
   ```

   > Resolve `../scripts/spec_flow_draft.sh` relative to this file's directory. Prints `HUB=docs/agents/specs/<topic>/specs.md` (exit 0), with `<topic>` derived from the title in kebab case. It writes nothing.

2. Propose that path (index plus parts) to the user, and mention that the single-file shape `docs/agents/specs/<topic>.md` is also accepted.
3. Record the agreed path:

   ```bash
   ../scripts/spec_flow_draft.sh "$REPO_PATH" <id> hub <hub_path>
   ```

   > Prints `HUB=<path>` (exit 0). On exit 2 it prints `ERROR=<reason>` and writes nothing: show the reason and ask for another path, with no attempt cap. Exit 1 means no Flow A or Flow B is recorded: **fail with** `Spec hub path` (see [push.md](push.md#failed-exits)).

4. If the user abandons the split while the hub path is being agreed, end it as declined, with the same `declined` report as above (summary: "Split of issue #<id> declined at the spec hub path.").

### 2.5 Shape of the set

Use the flow's shape to guide the discussion. A Flow B set that ends up with zero implementation issues is refused in the dialogue: suggest switching to Flow A, and if the user agrees, run `--set specs-first`. Changing the flow can clear the recorded hub, so run `--recorded` again afterwards and record the hub path again (2.4) if `HUB=` is empty.

## 3. Discuss

Hold an open dialogue with the user about how to break this issue into sub-issues: propose alternatives, ask follow-up questions, surface trade-offs. One topic is always how the sub-issues should be split — if the user has no preference, decide on their behalf. Use `docs/agents/arcanum-split-issue.md`'s checklist (when present) alongside the exploration from [explore.md](explore.md) and `FILE`'s own content to guide what to cover.

In Flow C, if a part of the work needs a design that no spec covers yet, propose a dedicated "write the spec" sub-issue (sequenced first) rather than having the split author the spec itself. In Flow A and Flow B, do not: the generation issue already covers it.

As the discussion progresses, append the outcome to `FILE` (the local issue draft from [fetch.md](fetch.md)) — add or update a section capturing what was decided (e.g. a `## Split` section listing the agreed sub-issues and the rationale behind the split). In Flow A and Flow B, list each sub-issue's type there, but never the flow and never a `**Spec hub:**` pointer: the split parent never carries one. Always write in English, translating if the conversation was in another language. If `FILE` already has a `**Spec hub:**` line, keep it verbatim at the top of the body: the push guard in step 4 re-inserts a dropped pointer, but keeping it is expected.

Keep discussing until the user says they're satisfied with the split overall.

## 4. Publish the parent draft to GitHub

Once satisfied, push the current state of `FILE` to the live GitHub issue immediately — before generating any sub-issue file — so the discussion is preserved even if a later step fails:

```bash
../../arcanum/_lib/issue_body_push.sh "$REPO_PATH" <id> <issue_file_path> --title "<Title>"
```

> Resolve `../../arcanum/_lib/issue_body_push.sh` relative to this file's directory. It guards the parent's `**Spec hub:**` pointer: it re-inserts a dropped pointer and refuses a changed one. Relay any `WARNING=` lines it printed to the user.

If it exits non-zero (a refused pointer change, a failed fetch of the current body, or a failed push), **fail with** `Publish parent draft` (see [push.md](push.md#failed-exits)), passing `--label-change <planning change>` if [fetch.md](fetch.md) derived one. No sub-issue has been created yet, so pass no `--sub-issue`.

Otherwise, proceed to [split.md](split.md).
