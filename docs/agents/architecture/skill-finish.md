# Skill Finish

Every in-scope issue skill ends the same way:

1. a fixed **closing report**, rendered by a shared script;
2. then the **next step**: an offer on `/dev/tty` for interactive skills (falling back to a structured `AskUserQuestion` when no TTY is available), or a `Next:` line for auto skills.

## Scope

| Skill | Kind |
| --- | --- |
| `discuss-issue` | interactive |
| `enhance-issue` | interactive |
| `plan-issue` | interactive |
| `arcanum-split-issue` | interactive |
| `arcanum-create-issue` | interactive |
| `auto-new-issue` | auto |
| `auto-enhance-issue` | auto |
| `auto-discuss-issue` | auto |
| `auto-plan-issue` | auto |
| `auto-fix-issue` | auto |
| `auto-rewrite-issue` | auto |
| `auto-resolve-issue` | auto |

Out of scope: `auto-fix-all`, `auto-monitor-issue-pr`, `auto-monitor-pr`, `monitor-issues`, `push-issue-to-queue`, `arcanum-migrate`, `arcanum-update`, `arcanum-check-config` (a read-only, single-shot query), `init-claude`, and the `toggle-*` skills. `auto-fix-all` keeps its own `OUTCOME=...` protocol toward its coordinator. It takes part only as a **nested caller** (see [Nested runs](#nested-runs)).

## Closing report

The report is always printed by `arcanum/_lib/finish_report.sh`. Skills never hand-format it, never add lines to it, and never paraphrase it. They relay its stdout verbatim as the last thing they print (before the next-step offer, for interactive skills).

### Format

```text
== <skill>: <STATUS> ==
<summary>
Issue: #<id> <issue url>
PR: #<n> <pr url>
Sub-issues: #<a> #<b> ...
Labels: <Before> -> <After>
Next: <command>
```

Line rules:

- The header line is always present. `<STATUS>` is the upper-cased `--status` value: `SUCCESS`, `DECLINED` or `FAILED`.
- The summary line is always present: the `--summary` text, one line, trimmed.
- `Issue:`, `PR:` and `Sub-issues:` are printed only when the matching value is set (by flag or by `--merge`), in that order.
- `Labels:` is printed once per label change, in the order given. Labels are shown as GitHub label names. An added label prints as `(none) -> <After>`, a removed one as `<Before> -> (none)`.
- `Next:` is printed once per `--next`, in the order given. Only auto skills pass `--next` (see [Auto skills](#auto-skills)).
- No blank lines inside the block. No trailing text.

### Exit paths

Every exit path of an in-scope skill ends with the report, including early exits:

- **success**: the skill did its job. `--status success`, with the links and label changes it produced.
- **declined**: the user stopped the flow on purpose, e.g. rejected a draft. `--status declined`. Links and label changes are only those that actually happened before the decline. No next-step offer and no `Next:` line. Auto skills never ask the user anything, so they never report `declined`.
- **failed**: a script or step failed and the skill cannot continue. `--status failed`, with the summary naming the failed step. No next-step offer and no `Next:` line.

A skill that exits on a `[C]hat` hand-off (from the next-step offer or any other `/dev/tty` prompt) does not print a second report.

### Example

```text
== plan-issue: SUCCESS ==
Plan written and committed for issue #123.
Issue: #123 https://github.com/darthjee/arcanum/issues/123
Labels: Refined -> Ready
```

followed, for this interactive skill, by the next-step offer for `/auto-resolve-issue 123`.

## Report script interface

```bash
arcanum/_lib/finish_report.sh <repo_path> --skill <name> --status success|declined|failed --summary "<text>" \
  [--issue <id>] [--pr <number>] [--sub-issue <id>]... \
  [--label-change <before_tag>:<after_tag>]... \
  [--next "<command>"]... \
  [--merge "<nested result>"]... \
  [--nested]
```

- `<repo_path>`: required first positional argument, per [Repo Path Threading](repo-path-threading.md). Used to resolve the GitHub domain and owner/repo (`arcanum/_lib/origin.sh`) to build the issue and PR URLs. The origin is read only when an `Issue:` or `PR:` line has to be printed, and no network call is made. The web domain is the origin domain, except `ssh.github.com`, which maps to `github.com`.
- Flags may appear in any order after `<repo_path>`. Repeatable flags keep their order. A repeated single-value flag (`--skill`, `--status`, `--summary`, `--issue`, `--pr`) keeps its last value.
- `--skill`: the skill name as printed in the header, e.g. `plan-issue`.
- `--status`: one of `success`, `declined`, `failed`. Anything else is a usage error.
- `--summary`: one line of free text, trimmed; empty or multi-line is a usage error. The only non-deterministic input; everything else is structured.
- `--issue`, `--pr`, `--sub-issue`: numeric ids. The script builds `https://<domain>/<owner>/<repo>/issues/<id>` and `.../pull/<n>`.
- `--label-change <before_tag>:<after_tag>`: canonical tag names from [Issue Tags](issue-tags.md), mapped to GitHub label names through `arcanum/_lib/tags.sh`. Either side may be empty (`:working` for an add, `fetched:` for a remove), but not both.
- `--next`: the exact command for the next step, e.g. `/auto-fix-issue 123`. Repeatable, for skills with one next step per issue.
- `--merge`: the full stdout of a nested run's `--nested` call (see [Nested runs](#nested-runs)), passed as one argument. Repeatable, one per nested run.
- `--nested`: print the result-data block instead of the report.

Output and exit codes:

| Case | stdout | Exit |
| --- | --- | --- |
| report rendered | the report block | `0` |
| `--nested` | the result-data block | `0` |
| usage error (missing or invalid flag, bad status, non-numeric id, unknown tag, repo with no origin, failed nested block merged into `success`) | nothing; error on stderr | `1` |

### Engine

`finish_report.sh` follows the shim pattern from [Script Engine](script-engine.md): `finish_report.sh` → `engine_dispatch.sh` → `finish_report_shell.sh`, or the native `core/bin/arcanum finish-report` command (`core/lib/commands/shared/FinishReport.js`). Both implementations ship together with a shell-vs-native parity spec, and `finish-report` is `"native"` in `arcanum/_lib/migration-status.json`, so it adds nothing to the backlog that blocks [Shell Engine Removal](../specs/shell-engine-removal.md). The script is pure formatting plus local git-origin parsing, with no `gh`/GitHub API dependency, so the shim forwards no env vars to the native path.

## Next-step offer (interactive skills)

After relaying a `success` report, an interactive skill runs:

```bash
arcanum/_lib/next_step_prompt.sh --repo <repo_path> --command "<command>" [--command "<command>"]... [--auto-key <skill>] [--no-prompt]
```

It follows the "TTY-first with `AskUserQuestion` fallback" convention in [Per-Repo Migrations](per-repo-migrations.md#script-driven-interaction): it owns the prompt on `/dev/tty` whenever a terminal is available. When `/dev/tty` cannot be opened (as in some agent-driven sessions, where the Bash tool has no controlling terminal), it does not fail: it exits `4` with `FALLBACK=chat`, and the skill asks the same question through `AskUserQuestion`. Free-text chat yes/no stays forbidden. It is a thin `engine_dispatch` shim for the `next-step-prompt` command (shell twin `next_step_prompt_shell.sh`). Its `migration-status.json` status is `"host-only"`, so under `engine.mode=docker` it runs native on the host and keeps the real `/dev/tty` (#760).

### Auto-next

Two optional flags let a next-step offer be skipped from config:

- **`--auto-key <skill>`** reads `next_step.auto.<skill>` through `config_chain_read <repo_path> next_step auto.<skill>` (`arcanum/_lib/config_chain.sh`: local state, then repo config, then global config; see [Shared State & Configuration Files](shared-state-and-configuration.md#the-next_step-namespace)). `config_chain_read` prints compact JSON, so only the JSON boolean `true` enables it. Absent, `null`, `false`, the string `"true"`, or any other value counts as disabled.
  - **Enabled**: the script prints `auto-continuing: <cmd> (next_step.auto.<skill>=true)` on **stderr** (`<cmd>` is the first `--command`, verbatim), then `CHOICE=yes` and `AUTO=true` on stdout, and exits `0`. `/dev/tty` is never probed.
  - **Enabled, with clear**: when auto fires, the script also reads `next_step.clear.<skill>` the same way (`config_chain_read <repo_path> next_step clear.<skill>`). When it is the JSON boolean `true`, stdout gets a third line, `CLEAR=true`, right after `AUTO=true`, and the stderr notice names both keys: `auto-continuing: <cmd> (next_step.auto.<skill>=true, next_step.clear.<skill>=true)`. Any other value, absence, or a failed clear read means no `CLEAR` line and today's notice; a clear-read failure never turns an auto-continue into an error or a prompt. The clear key is never read when `--auto-key` is omitted or auto does not fire.
  - **Disabled**: behavior is unchanged (the TTY prompt, or the exit-`4` `FALLBACK=chat` path).
- **`--no-prompt`** never prompts and never probes `/dev/tty`. It is meant for auto skills, which must never block on a prompt. With `--auto-key` and the key enabled, the output is the same as `--auto-key` alone (notice, `CHOICE=yes`, `AUTO=true`, and `CLEAR=true` when the clear key is also enabled). Otherwise (key disabled, or no `--auto-key`), it prints `CHOICE=no` and exits `0`.

Argument validation still runs first: a usage error exits `1` before any config read or TTY probe. The notice goes to stderr so stdout keeps its key=value protocol, and `AUTO=true` always comes right after `CHOICE=yes`, followed by `CLEAR=true` only when the clear key is enabled. With the clear key unset or `false`, output is byte-identical to before the clear keys existed.

Which skill passes which key is listed in the [Next-step map](#next-step-map). With every key absent or `false`, every offer behaves exactly as without the flags. The keys are set through init-claude's `setup_auto_next.md` step (repo config) or the three `/arcanum-migrate` migrations `arcanum/migrations/repos/2.0.0/001.sh`, `002.sh` and `003.sh` (local, repo and global); see [Shared State & Configuration Files](shared-state-and-configuration.md#the-next_step-namespace).

#### Clearing

When an automatic hop also reports `CLEAR=true` (both `next_step.auto.<skill>` and `next_step.clear.<skill>` are `true`), the skill hands the next command off to a cleared context instead of running it inline. `<cmd>` is exactly the offered command, e.g. `/discuss-issue <id>`, `/auto-plan-issue <id>` or `/loop /auto-resolve-issue <id>`.

Ordering is fixed: finish all work first (pushes, label changes, plan commit and push), print the closing report, relay the `auto-continuing: ...` notice, then clear, then the next command runs. Nothing the next skill needs may be left only in the conversation.

The skill uses the first level that works:

1. **Mod.** If `mcp__arcanum-next-step__handoff` is in the tool list (the `arcanum-next-step` mod is loaded), call it with `{ command: "<cmd>" }`. On a success result, end the turn with no further output; the mod runs `/clear` and then `<cmd>` once the turn ends.
   - Error `a handoff is already pending: ...`: end the turn. The first handoff is still scheduled, so falling back would fire the command twice.
   - Any other error result (`handoff only runs arcanum skills`, `only available on the main loop`, `handoff failed`): go to level 2.
2. **Wakeup and user `/clear`.** Call `ScheduleWakeup(delaySeconds=60, prompt="<cmd>", reason="clearing context before <cmd>", noop=false)`, loading it with `ToolSearch` first if it is deferred. On success, print exactly one line, `type /clear now; <cmd> resumes in ~60s`, and end the turn. A pending wakeup survives `/clear` (spike #791), so `<cmd>` fires into the cleared context, or in place if the user did not clear in time. This level applies to every interactive skill, whether or not the run is inside `/loop`; `ScheduleWakeup` is called here only to resume `<cmd>` after the user's `/clear`. If the tool is missing or the call fails, go to level 3.
3. **In place.** Print one line, `clear skipped: <reason>`, and run `<cmd>` inline exactly as on a plain `AUTO=true`.

Notes:

- A mod-submitted prompt arrives labelled as plugin-sent. The next skill treats it like a typed command.
- A user message typed during the wakeup delay does not cancel the hop. The next skills are idempotent (draft resume, "plan already exists", branch reuse), so running them after an interjection is safe.
- Only automatic hops clear. A manual `[Y]es` answer never clears, and without `CLEAR=true` behavior is unchanged.
- Nested runs never chain, so they never clear.
- **Top-level `auto-plan-issue`**: the spawned architect cannot hand off itself, so on `CHAIN=yes` followed by `CLEAR=true` its report ends with `AUTO_CLEAR=true` and then `AUTO_NEXT=/loop /auto-resolve-issue <id>` (`AUTO_NEXT=` is always last; there is no `AUTO_CLEAR` line otherwise). The `SKILL.md` coordinator relays everything above those control lines, never prints them, and applies the levels above, where level 3 is its usual inline `loop` invocation plus the `clear skipped` notice. It never re-reads config: `auto_next.sh` is the only source of truth.
- **`discuss-issue` first offer**: with `CLEAR=true`, `/auto-plan-issue <id>` runs **top-level** after the clear, not nested. Before handing off, discuss-issue still bootstraps the branch and commits and pushes the issue file on `issue-<id>`, and it stays on `issue-<id>` (no `checkout_safe_branch.sh`) so the top-level `auto_next.sh` branch check passes. It prints its push-only `success` report, whose summary says planning hands off to `/auto-plan-issue <id>`.
- **Top-level `auto-plan-issue` bookkeeping**: on that clearing path (and on every other top-level exit from `issue-<id>`), `auto_next.sh` also pushes the plan, marks the issue `Ready` (the `Refined` → `Ready` swap, reported as `--label-change refined:ready`) and, when it does not chain, releases the working tree to the safe branch. See [Auto-next](#auto-next) and the [Next-step map](#next-step-map).
- **Unattended `/loop` skills (`auto-fix-all`, `monitor-issues`)** use the same level 1 when their `clear_context` toggle is on. They hand off `/loop /auto-fix-all` or `/loop /monitor-issues`, the same command their wakeup used, wrapped in `/loop`. They skip level 2, because nobody may be there to type `/clear`. Their fallback replaces level 3: print `clear skipped: <reason>`, then the existing 60-second `ScheduleWakeup` re-entry, which restarts the skill without freeing context.
- These are not next-step hops. They are driven by the skill's own `clear_context` key, not by `next_step.clear.*`/`CLEAR=true`.

### Prompt

The prompt is written to `/dev/tty` (never stdout) and always shows the exact command(s), so the user can decline and run them by hand later:

```text
Next step: /auto-fix-issue 123
Run it now? [Y]es / [N]o / [C]hat:
```

With more than one `--command`, each is listed on its own indented line under `Next steps:`, and `[Y]es` means run all of them, in the order listed.

Input is read from `/dev/tty`, case-insensitive; `y`/`yes`, `n`/`no`, `c`/`chat` are accepted. Anything else re-prompts.

### Output protocol

| Choice | stdout | Exit |
| --- | --- | --- |
| `[Y]es` | `CHOICE=yes` | `0` |
| `--auto-key` key enabled (with or without `--no-prompt`) | `CHOICE=yes` then `AUTO=true`; notice on stderr | `0` |
| `--auto-key` key enabled and `next_step.clear.<skill>` `true` (with or without `--no-prompt`) | `CHOICE=yes`, `AUTO=true`, then `CLEAR=true`; two-key notice on stderr | `0` |
| `--no-prompt`, key disabled or no `--auto-key` | `CHOICE=no` | `0` |
| `[N]o` | `CHOICE=no` | `0` |
| `[C]hat` | `CHOICE=chat` then `CHAT_CONTEXT=next_step` | `3` |
| `/dev/tty` cannot be opened | `FALLBACK=chat`, then one `COMMAND=<cmd>` line per `--command`, in the order given (verbatim) | `4` |
| usage error (missing `--repo`, empty or missing `--command`, empty or missing `--auto-key` value, unknown argument), `--repo` not a directory, or `/dev/tty` closed/EOF before a valid answer | nothing; error on stderr | `1` |

Exit `3` mirrors the migrations runner's `[C]hat` hand-off. Argument validation runs before any config read and before the TTY probe, so a usage error exits `1` even when no TTY is available — a real error is never turned into a chat question.

The TTY device is overridable through `ARCANUM_TTY_DEVICE` (default `/dev/tty`). This is **test-only** — specs point it at a missing path to simulate "no TTY" — and not a user-facing setting.

### Skill-side rules

- **`CHOICE=yes`**: invoke the next skill inline, in the same session. This is a **chained** run, not a nested one: the next skill runs as a top-level skill (no `NESTED=true`) and prints its own report and next step.
- **`CHOICE=yes` with `AUTO=true`**: handled exactly like `[Y]es` (a chained run). The skill relays the stderr notice line to the user, so the automatic hop is visible.
- **`CLEAR=true`** (only ever after `AUTO=true`): the hop asked for the conversation context to be cleared before the chained command runs. Hand off per [Clearing](#clearing) instead of running the command inline.
- **`CHOICE=no`**: end. The report is already printed, and its command is the user's manual path.
- **`CHOICE=chat`** (exit `3`): return to the conversation. Do not run the next step unless the user asks for it in chat.
- **`FALLBACK=chat`** (exit `4`): no TTY was available. Ask with `AskUserQuestion`, naming the exact command(s) from the `COMMAND=` lines, with the options **Yes** (run it now; with several commands, run all of them in order), **No**, and **Chat**. Map the answer onto the branches above: Yes → `CHOICE=yes`, No → `CHOICE=no`, Chat → `CHOICE=chat`. A free-text "Other" answer is treated as Chat, with the text as context. A dismissed or rejected question is treated as No. If `AskUserQuestion` is unavailable (e.g. headless `claude -p`, or the tool is denied), print "Next step: `<cmd>` (run it manually)" and end.
- **Exit `1`**: treat as `no`, and tell the user in one line that the next-step prompt failed, quoting its stderr.

Apart from the exit-`4` `AskUserQuestion` fallback, the skill never re-asks in chat, and it never changes the command that was shown.

## Auto skills

Auto skills never prompt. On `success` they pass the next command(s) as `--next`, so their report ends with `Next: <command>`. On `declined` or `failed` they pass no `--next`. When invoked through a slash command, the skill's `SKILL.md` relays the architect's closing report to the user verbatim.

## Nested runs

A run is **nested** when another skill executes it as a step of its own flow, reading its `steps/run.md` directly. Current nested callers:

- `auto-resolve-issue/steps/process_one_issue.md` (run by `auto-resolve-issue`, and by `auto-fix-all` for each queued issue) runs `auto-new-issue`, `auto-plan-issue` and `auto-fix-issue`;
- `discuss-issue/steps/discuss_and_save.md` §8 runs `auto-plan-issue`.

Only the outermost skill prints a report.

### How a skill knows it is nested

Explicitly, never inferred from the environment, the branch or the presence of other state. The caller says so when it hands over, the same way it threads `REPO_PATH`: its step reads "follow `<skill>/steps/run.md` for `<id>`, carrying `REPO_PATH` forward unchanged, with `NESTED=true`". Absence of `NESTED=true` means top level. A nested run passes `NESTED=true` on to any run it nests in turn.

A chained run (next-step offer accepted) is never nested.

### What a nested run hands back

The nested run calls `finish_report.sh` on every exit path with the same flags it would use at top level, minus `--next`, plus `--nested`. Instead of the report, the script prints the result data:

```text
FINISH_SKILL=<skill>
FINISH_STATUS=success|declined|failed
FINISH_SUMMARY=<summary>
FINISH_ISSUE=<id>
FINISH_PR=<n>
FINISH_SUB_ISSUE=<id>
FINISH_LABEL_CHANGE=<before_tag>:<after_tag>
```

- `FINISH_SKILL`, `FINISH_STATUS` and `FINISH_SUMMARY` are always present, in that order.
- The other keys appear only when set. `FINISH_SUB_ISSUE` and `FINISH_LABEL_CHANGE` repeat, once per value, in the order given. Label changes stay canonical tags, not GitHub label names.
- `--next` is ignored with `--nested`.

The nested run ends its turn by relaying exactly this block to its caller, with no report and no `Next:` line.

### How the outermost skill merges it

The outermost skill passes each nested block to its own `finish_report.sh` call as a `--merge "<block>"` argument. The script then:

- keeps the caller's own `--skill`, `--status` and `--summary`;
- fills `Issue:` and `PR:` from the nested data only when the caller did not pass them;
- appends nested sub-issues and label changes after the caller's own, dropping exact duplicates;
- ignores unknown lines in the block (and validates the known ones as it would the matching flags);
- if a nested `FINISH_STATUS` is `failed` and the caller passed `success`, it is a usage error (exit `1`): the caller must report the failure itself.

`discuss-issue` goes further: a nested `auto-plan-issue` block with `FINISH_STATUS=failed` or `declined` makes `discuss-issue` report its own `failed` status, and it never merges such a block.

`auto-fix-all` is the exception: it is out of scope and keeps reporting `OUTCOME=...` to its coordinator. It still passes `NESTED=true`, so its nested runs stay silent. This includes the `auto-enhance-issue` and `auto-discuss-issue` runs it spawns before the per-issue pipeline (`auto-fix-all/steps/run_stages.md`), only when the issue's start step calls for them (both for `enhance`, only discuss for `discuss`, neither for `plan`, `implement` or `monitor`), of which it reads only the `OUTCOME=` and `QUESTION=` lines. It never relays or merges their blocks; it only reads them, e.g. `FINISH_STATUS=failed` becomes `OUTCOME=blocked AGENT=architect ACTION="<FINISH_SUMMARY>"` (or `OUTCOME=spec-blocked REASON="<FINISH_SUMMARY>"` when the nested `auto-plan-issue` summary starts with `spec not ready:` or `spec scope divergence:`), and `FINISH_PR` gives it the PR number opened by `auto-fix-issue`.

## Next-step map

| Skill | Next command(s) | Delivery | Auto key |
| --- | --- | --- | --- |
| `enhance-issue` | `/discuss-issue <id>` | offer | `next_step.auto.enhance-issue` (never for an `Epic`, see below) |
| `discuss-issue` | `/auto-plan-issue <id>`, run nested; then `/loop /auto-resolve-issue <id>` | offer (twice, see below) | first offer: `next_step.auto.discuss-issue`; second offer: `next_step.auto.auto-plan-issue` |
| `plan-issue` | `/loop /auto-resolve-issue <id>` | offer | `next_step.auto.auto-plan-issue` |
| `arcanum-split-issue` | `/enhance-issue <sub-id>`, one per sub-issue created in this run | offer (all in one prompt) | - |
| `arcanum-create-issue` | `/arcanum-split-issue <id>` when the issue was created as an `Epic` (`EPIC=true`), otherwise `/discuss-issue <id>` | offer | - |
| `auto-new-issue` | `/auto-plan-issue <id>` | `Next:` | - |
| `auto-plan-issue` | `/loop /auto-resolve-issue <id>` | `Next:` (top level may chain, see below) | `next_step.auto.auto-plan-issue` |
| `auto-enhance-issue` | none | - | - |
| `auto-discuss-issue` | none | - | - |
| `auto-fix-issue` | `/auto-monitor-issue-pr <id>` | `Next:` | - |
| `auto-rewrite-issue` | `/discuss-issue <id>`, one per rewritten issue | `Next:` | - |
| `auto-resolve-issue` | none | - | - |

Notes:

- **`discuss-issue`** has a two-phase ending. After pushing the issue, it offers `/auto-plan-issue <id>` **before** printing any report, since the report depends on the answer. On yes, it runs `auto-plan-issue` **nested** (it still owns the plan push and the `Refined` → `Ready` swap afterwards), then prints one merged report and offers `/loop /auto-resolve-issue <id>`. On no, chat, or an unavailable prompt, it prints its push-only report with no second offer. When the first offer auto-fires with `CLEAR=true`, it instead stays on `issue-<id>`, prints its push-only report and hands off `/auto-plan-issue <id>` to run **top-level** after the clear (see [Clearing](#clearing)). That top-level run then pushes, marks `Ready` and releases to the safe branch through `auto_next.sh`.
- **Auto keys** (see [Auto-next](#auto-next)): a `true` key turns the offer into a chained top-level run of the offered command, never a `NESTED=true` one. A chain continues hop by hop while each hop's key is `true`: `/enhance-issue` → `/discuss-issue` → `/auto-plan-issue` → `/loop /auto-resolve-issue`. The `next_step.auto.auto-plan-issue` key names the step that just finished (a plan exists), so it covers discuss-issue's second offer and `plan-issue`'s offer as well as `auto-plan-issue`'s own `Next:` line. A hop whose `next_step.clear.<skill>` key is also `true` hands off per [Clearing](#clearing), so the next command starts from a cleared context.
- **`/loop /auto-resolve-issue <id>`** is the offered command itself, for a manual `[Y]es` too, so the offer, the auto-continuing notice and what actually runs are the same command, and `auto-resolve-issue`'s `ScheduleWakeup` monitoring always works. It runs through the `loop` skill.
- **`enhance-issue`** never auto-chains for an `Epic`. Before its offer it runs `auto-fix-all/scripts/github.sh has-label <repo_path> <id> Epic` and passes `--auto-key enhance-issue` only on exit `1` (labels fetched, no `Epic`). On exit `0` (an `Epic`) or `2` (the labels could not be determined), it omits `--auto-key`, so the check fails safe and the normal offer is kept.
- **Top-level `auto-plan-issue`** decides whether to chain through `auto-plan-issue/scripts/auto_next.sh <repo_path> <id>`, on both success exits (plan written, and plan already exists), before its success report. The script prints `CHAIN=yes` (followed by `CLEAR=true` when the prompt reported it, i.e. `next_step.clear.auto-plan-issue` is also `true`, then `READY=<b>`), or `CHAIN=no` with `REASON=branch|config|push` (never followed by `CLEAR`). Whenever HEAD is `issue-<id>` it always pushes the plan commit (chaining or not) and marks the issue `Ready` (best-effort; its output goes to stderr), printing `READY=true|false`. It chains only when `next_step.auto.auto-plan-issue` is `true` (read with `next_step_prompt.sh --no-prompt`); a failed push means no chain (`REASON=push`, staying on `issue-<id>`). When it does not chain because of config, it releases the working tree to the safe branch (as `checkout_safe_branch.sh` does; best-effort, stderr only) and prints `CHAIN=no`, `REASON=config`, `READY=<b>`, `RELEASED=<b>`; a refused release is not a failure. Stdout forms: `CHAIN=yes` [`CLEAR=true`] `READY=<b>`; `CHAIN=no` `REASON=config` `READY=<b>` `RELEASED=<b>`; `CHAIN=no` `REASON=push|branch`. Rule: a run that does not chain into a step needing `issue-<id>` ends pushed and on the safe branch. On `CHAIN=yes` the spawned architect relays the notice, prints its report, and ends with one last line, exactly `AUTO_NEXT=/loop /auto-resolve-issue <id>`. It does not run the command itself, because `/loop` and its `ScheduleWakeup` need the main session. `auto-plan-issue/SKILL.md`'s coordinator relays everything except that last line, then runs the command through the `loop` skill as a chained top-level run. When `CHAIN=yes` is followed by `CLEAR=true`, the architect's report ends with `AUTO_CLEAR=true` and then `AUTO_NEXT=...` (always last), and the coordinator, which never prints either line, hands the command off per [Clearing](#clearing) instead of running it inline. Otherwise the run ends with its normal `Next:` line.
- **Branch safety**: a chained `/loop /auto-resolve-issue <id>` bootstraps `issue-<id>` itself (through `auto-fix-all/scripts/checkout_from_main.sh`), so it is safe as long as the plan is already pushed on that branch. `plan-issue` commits and pushes the plan on `issue-<id>` (through `commit_plan.sh`) before its offer. discuss-issue pushes the nested plan on `issue-<id>`, then releases the working tree through `checkout_safe_branch.sh`, before its second offer. A top-level `auto-plan-issue` only chains from `issue-<id>`, after a successful push, through `auto_next.sh` (below). It bootstraps `issue-<id>` itself in Step 1 (through `checkout_from_main.sh`), so the `auto_next.sh` branch check passes whether it was chained from `discuss-issue` or run on its own.
- **Nested runs never chain**: a nested `auto-plan-issue` (run by discuss-issue or by the per-issue pipeline) never calls `auto_next.sh`, and returns its `FINISH_*` block as usual.
- **`arcanum-split-issue`** always points at `/enhance-issue`, not `/discuss-issue`: split sub-issues start as drafts, and `enhance-issue` then offers `/discuss-issue` itself. On yes, each `/enhance-issue` runs as a chained run, one after the other, each with its own report and offer. Before its success report, the skill's own `scripts/finish.sh` (the `arcanum-split-issue-finish` migrated entrypoint) relabels the parent `Planning` → `Split`, deletes the local working files and releases the working tree; the report's `planning:split` label change is passed only once it has run.
- **`arcanum-create-issue`** picks its single next command from the `EPIC=` key printed by `scripts/publish.sh`: an Epic goes to `/arcanum-split-issue`, any other issue to `/discuss-issue`. The applied labels are named in the `success` summary rather than passed as `--label-change` (which only accepts canonical pipeline tags), and the summary says so when `shipit` was asked for but not confirmed. A `declined` report (the user abandoned the run) names the kept draft path. Answering **Chat** at the final confirmation is not an exit: the run stays open, with the draft kept and no report yet, so the user can keep refining and publish later in the same run.
- **`auto-resolve-issue`** ends with `success` once the PR is merged, `declined` for an Epic or when the user stops after a closed PR, a blocked dispatch, or a stuck or timed-out CI wait, and `failed` when no id was given or the plan step failed on the declared spec (`OUTCOME=spec-blocked`, no question asked). It passes no `--next`: a merged PR is the end of the pipeline. Its `pending` reschedule via `ScheduleWakeup` is not an exit and prints no report. Like `auto-fix-all`, it reads the spawned architect's `OUTCOME=...` rather than merging nested `FINISH_*` blocks. The merged outcome is `OUTCOME=merged RELEASED=<b>`: the pipeline has already released the working tree to the safe branch, and a `declined` or `failed` exit reached after the bootstrap releases it before the report. A refused release is stated inside the report's summary (see [Safe-branch parking](branch-bootstrap-and-merge-conflicts.md#safe-branch-parking-for-github-only-skills)).
- **`auto-rewrite-issue`** processes a queue: it lists one `Next:` line per issue it rewrote, reports `success` if at least one id was rewritten (naming failed and skipped ids in the summary), `success` with no `Next:` on an empty queue or when every popped id was skipped, and `failed` if no id was rewritten and at least one failed. A skipped id is one labelled `Enqueued`, `Needs Input` or `Ready for Work` when popped (see [Issue Tags](issue-tags.md)); it is named in the summary and gets no `Next:` line.

## See also

- [Script Preference](script-preference.md): why the report is a script, not prose.
- [Per-Repo Migrations](per-repo-migrations.md): the `/dev/tty` `[Y]es`/`[N]o`/`[C]hat` convention and exit-`3` hand-off.
- [Script Engine](script-engine.md): the shim → `engine_dispatch.sh` → shell/native pattern, and its native-only variant (`engine_dispatch --native-only`, no shell side) used by new skills.
- [Repo Path Threading](repo-path-threading.md): the explicit `repo_path` argument.
- [Issue Tags](issue-tags.md): canonical tags and their GitHub labels.
- [Cross-Skill References](cross-skill-references.md): how a caller reads another skill's `steps/run.md` directly.
