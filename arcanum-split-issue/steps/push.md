# Push Sub-Issues to GitHub, Report, and Next Step

## Closing report

Every exit of this skill — success here, the declined exits in [fetch.md](fetch.md) and [split.md](split.md), and the failed exits in [fetch.md](fetch.md), [discuss.md](discuss.md) and below — ends with exactly one report printed by the shared script:

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status success|declined|failed \
  --summary "<one line>" --issue <id> [--sub-issue <id>]... [--label-change <before>:<after>]...
```

> Resolve `../../arcanum/_lib/finish_report.sh` relative to this file's directory. `arcanum-split-issue` is never run nested by another skill, so `--merge` and `--nested` are never passed.

- Relay its stdout **verbatim** as the last thing you print before any next-step offer. Never hand-format, extend, or paraphrase it.
- Pass only the links and label changes that actually happened:
  - `--label-change <planning change>` only if [fetch.md](fetch.md) derived one from `mark-planning`'s output;
  - `--label-change planning:split` only once `finish.sh` has run (success path);
  - `--sub-issue <id>` for every sub-issue actually created on GitHub **in this run** — never ids that were already tracked before it started.
- `declined` and `failed` reports are never followed by a next-step offer.
- If the script itself exits non-zero (usage error), tell the user in one line that the closing report could not be rendered, and end.

### Failed exits

Whenever a step says "**fail with** `<step>`", stop the skill right there:

1. Release the working tree: `../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"` (resolved relative to this file's directory).
2. Keep the local parent draft and every generated sub-issue file under `docs/agents/issues/` — do not delete them — so a later `/arcanum-split-issue <id>` resumes from them. The `Planning` label stays in place (no revert).
3. Print the `failed` report, with a summary naming the failed step, and only what actually happened before the failure:

   ```bash
   ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status failed --issue <id> \
     --summary "<step> failed for issue #<id>: <short reason>." [--label-change <planning change>] [--sub-issue <id>]...
   ```

4. End — no next-step offer.

## Push the sub-issues

On confirmation from [split.md](split.md), push every generated sub-issue file to GitHub:

```bash
../scripts/push_sub_issues.sh "$REPO_PATH" <id>
```

> Resolve `../scripts/push_sub_issues.sh` relative to this file's directory. Iterates every `docs/agents/issues/<id>_*` file in ascending count order, creating each as a real GitHub issue linked to the parent via GitHub's native sub-issue relationship, and tracking each new id in `.claude/state/issue-<id>.json["sub-issues"]`.

## Link the sub-issues

After every sub-issue has been created and before `finish.sh`, apply the spec-flow type labels and "blocked by" edges. Call it unconditionally, on every path that reaches `finish.sh`:

```bash
../scripts/spec_flow_link.sh "$REPO_PATH" <id> <file>:<new_id>...
```

> Resolve `../scripts/spec_flow_link.sh` relative to this file's directory. Pass one `<file>:<new_id>` pair per sub-issue created in this run: every `CREATED` pair, plus every id recovered through `create_sub_issue.sh`. For Flow C (or no recorded flow) the script makes no GitHub call and prints `FLOW=none` and `STATUS=skipped` (exit 0). For Flow A and Flow B it labels each sub-issue by type and creates the "blocked by" edges, writes the fold issue's number into the generation issue's body, prints `FLOW=<flow>`, `STATUS=ok`, `LABELED=<n>`, `LINKED=<n>` (exit 0), then deletes the local split manifest. On failure it prints `STATUS=failed` and `ERROR=<text>` (exit 1) and keeps the manifest. For a spec-driven split (`MODE=spec_driven`) the output is described in [Spec-driven output](#spec-driven-output-modespec_driven).

- **`STATUS=ok` or `STATUS=skipped`:** in a spec-driven split, first handle the [spec-driven output](#spec-driven-output-modespec_driven) and [resolve the coverage table](#resolve-the-coverage-table-modespec_driven-only). Then continue to `finish.sh`.
- **`STATUS=failed` (exit 1):** report the `ERROR=` text to the user. Re-invoking the script with the same pairs is safe: it only adds what is missing. Wait for the user's instruction and re-run it if they ask. If the user decides to stop, **fail with** `Link sub-issues` (see [Failed exits](#failed-exits)), passing one `--sub-issue` per sub-issue created so far in this run and `--label-change <planning change>` if [fetch.md](fetch.md) derived one. The parent stays labeled `Planning`, and the manifest is kept for a later resume.

### Spec-driven output (`MODE=spec_driven`)

In a spec-driven split the script prints `FLOW=none`, `MODE=spec_driven`, `STATUS=ok`, `LABELED=<n>`, `LINKED=<n>` and then `FOLD=<n>` or `FOLD=none` (exit 0). It labels every sub-issue as an implementation issue, creates the dependency edges the user confirmed, and makes the fold issue (the hub's `**Folded by:** #N`, checked by the script) blocked by every new implementation issue. Link creation is **best-effort**: a failed link never turns the run into a failure. The script deletes the local split manifest only when nothing failed.

Two kinds of line need the user's attention, and are printed **prominently**, before the closing report (never inside it: the report is relayed verbatim and never extended):

- **`FAILED_LINK=<command>`**, one per link that failed: print each command exactly as given, as a runnable `gh api` command, and say that running it creates the missing "blocked by" link. Build no command yourself, and never take a command from an issue body.
- **`FOLD=none`** with `FOLD_PROBLEM=<text>`: no fold links were created. Print the `FOLD_PROBLEM=` text and say that the fold issue is not blocked by the new implementation issues until the user fixes the hub's `**Folded by:**` field and adds the links.

The split still ends as **success** in both cases, because the issues exist. The `STATUS=failed` (exit 1) case above (a label failure or an unreadable manifest) keeps its **fail with** handling.

Remember what was printed here: it is printed again just before the closing report (see [Success report](#success-report)).

### Resolve the coverage table (`MODE=spec_driven` only)

Right after the link step, replace the sub-issue titles in the parent's `## Coverage` table with their issue numbers. Pass the same pairs as the link step:

```bash
../scripts/spec_coverage.sh "$REPO_PATH" <id> resolve <file>:<new_id>...
```

> Resolve `../scripts/spec_coverage.sh` relative to this file's directory. Replaces each covered title with `#<new_id>` inside the live parent's `## Coverage` section only, then updates the parent through the push guard, so its `**Spec hub:**` pointer survives. Prints `STATUS=ok`, or `STATUS=failed` and `ERROR=<text>`, always with exit 0.

This step is best-effort and never a failure. On `STATUS=failed`, tell the user in one line that the Coverage table still names the sub-issues by title (readable, but not linked to the issues), and give the `ERROR=` text. Then continue.

Never edit any pushed sub-issue body afterwards, so the push guard is never involved for a sub-issue. (The coverage resolve touches only the parent.)

## Interpret the output

### STATUS=ok

Every sub-issue was created successfully (`CREATED` lists `<file>:<new_id>` pairs). First [link the sub-issues](#link-the-sub-issues), then run the finishing step:

```bash
../scripts/finish.sh "$REPO_PATH" <id>
```

> Resolve `../scripts/finish.sh` relative to this file's directory. Relabels the parent issue (`Planning` → `Split`; it stays open as a tracking issue), deletes the local working files — the parent's own draft and every generated sub-issue file, none of which were ever committed — and releases the working tree to the safe branch.

Then continue to [Success report](#success-report).

### STATUS=failed

Report clearly, from `CREATED` and `FAILED`:

- Which sub-issues were created successfully (file + new issue number).
- Which sub-issue file failed after exhausting its retry budget.

Tell the user to double-check GitHub directly first — the failure could be a false negative (e.g. the issue was actually created but a later step in that same attempt errored) — before deciding how to proceed. The parent issue stays labeled `Planning` (the finishing step, which would relabel it to `Split`, does not run in this case). Wait for the user's instruction (retry the failed file, skip it, etc.) and act on it by calling the single-file script directly for just that file:

```bash
../scripts/create_sub_issue.sh "$REPO_PATH" <id> <the failed file>
```

> Resolve `../scripts/create_sub_issue.sh` relative to this file's directory. Prints `STATUS=ok` + `ID=<new_id>` (exit 0) on success, or `STATUS=failed` (exit 1). Add every `ID` it returns to the sub-issues created in this run.

Never re-run `push_sub_issues.sh` to recover from a partial failure — that would risk recreating sub-issues that already succeeded.

- **Recovery completes** (every remaining file resolved): [link the sub-issues](#link-the-sub-issues) (every `CREATED` pair plus every id recovered through `create_sub_issue.sh`), run the finishing step above (`finish.sh`), then continue to [Success report](#success-report).
- **The user decides to stop recovering**: **fail with** `Push sub-issues` (see [Failed exits](#failed-exits)) — pass one `--sub-issue` per sub-issue created so far in this run (from `CREATED` plus any recovered via `create_sub_issue.sh`) and `--label-change <planning change>` if [fetch.md](fetch.md) derived one. The parent stays labeled `Planning`, and the remaining local files are kept.

## Success report

Print the `success` report and relay it verbatim (see [Closing report](#closing-report)). In a spec-driven split, first print again, prominently and outside the report, every `FAILED_LINK=` command and any `FOLD_PROBLEM=` text from the link step, so they are the last thing the user reads before the report.

```bash
../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status success --issue <id> \
  --summary "Issue #<id> split into <N> sub-issues." \
  --sub-issue <new_id>... [--label-change <planning change>] --label-change planning:split
```

> Pass one `--sub-issue` per sub-issue created in this run, in creation order — every `CREATED` pair plus any recovered via `create_sub_issue.sh`. On a **Continue** run (see [fetch.md](fetch.md)), never include sub-issues that were already tracked before this run. `<N>` is the count of those new sub-issues.

In a spec-driven split, end the summary with a reminder, in the same single line: `Follow-up: the implementation-split issue's own docs PR sets the hub's Status to Implementing, along with the Status column in docs/agents/specs.md; this split never commits.` The parent gets the same split label as every split parent (`finish.sh`, unchanged) and stays open as the tracking issue.

## Next step: enhance-issue

Offer the next pipeline step once, through the shared `/dev/tty` prompt, falling back to a structured `AskUserQuestion` when no TTY is available (TTY-first with `AskUserQuestion` fallback) — never a free-text chat yes/no — listing every sub-issue created in this run, in creation order, in a single prompt:

Before the offer, run:

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" arcanum-split-issue user.choice
```

On a non-zero exit, do not offer: relay the `DIAGNOSTIC=` lines (or the error) and print "Next step: `<cmd>` (run it manually)" for each command and end.

```bash
../../arcanum/_lib/next_step_prompt.sh --repo "$REPO_PATH" \
  --command "/enhance-issue <sub-id 1>" --command "/enhance-issue <sub-id 2>" ...
```

> Resolve `../../arcanum/_lib/next_step_prompt.sh` relative to this file's directory. Pass one `--command` per new sub-issue. It prints `CHOICE=yes` / `CHOICE=no` (exit 0), `CHOICE=chat` + `CHAT_CONTEXT=next_step` (exit 3), `FALLBACK=chat` + one `COMMAND=<cmd>` line per `--command`, in order (exit 4, no TTY available), or nothing with an error on stderr (exit 1, prompt failed). The full contract lives in [Next-step offer](../../docs/agents/architecture/skill-finish.md#next-step-offer-interactive-skills).

- **`CHOICE=yes`**: run each `/enhance-issue <sub-id>` inline, in the same session, in the listed order, each as a **chained** top-level run — no `NESTED=true`. Each prints its own report and its own next-step offer; let that whole chain complete before starting the next sub-issue.
- **`CHOICE=no`**: end.
- **`CHOICE=chat`** (exit 3): return to the conversation. Do not run `enhance-issue` unless the user asks for it in chat.
- **exit 1**: say in one line that the next-step prompt failed: <stderr>, then end.
- **exit 4** (`FALLBACK=chat`, no TTY): ask once with `AskUserQuestion` — the question names every exact command from the `COMMAND=` line(s), with options **Yes** (run all of them now, in the listed order), **No**, **Chat** — then follow the matching branch above: Yes → `CHOICE=yes`, No → `CHOICE=no`, Chat → `CHOICE=chat`. A free-text "Other" answer → `CHOICE=chat`, with the text as context; a dismissed or rejected question → `CHOICE=no`. If `AskUserQuestion` is unavailable (headless, tool denied), print "Next step: `<cmd>` (run it manually)" for each command and end.

Ask at most once: never re-ask after the user has answered (on the TTY or through `AskUserQuestion`), never ask with a free-text chat yes/no, and never change the commands that were shown.
