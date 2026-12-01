# Flow Choice and Interaction

Hub: [specs.md](specs.md)

This part defines how the per-issue flow choice (see [flows.md](flows.md)) is known after a split, which config keys shape the split's flow question, and how that question and the resolver dialogue (see [dialogue.md](dialogue.md)) are presented.

## Flow choice persistence

The per-issue flow choice is **derived, not stored**. There is no flow label, body line or state-file entry.

- **During the split session**, the choice lives only in the split's local draft, so a resumed `/arcanum-split-issue` does not ask it again.
- **After the push**, the artifacts are the record:
  - the pointer line (present for Flow A and Flow B, absent for Flow C);
  - the issue type labels (generation, enhancement, implementation-split, implementation, fold);
  - the GitHub "blocked by" dependencies;
  - the hub's `Status` and `**Folded by:**`.

Downstream skills never read a flow value:

| Consumer | What it reads instead |
| --- | --- |
| `discuss-issue`, `plan-issue`, `auto-plan-issue` | The pointer, through the resolver ([resolver.md](resolver.md)) |
| Spec-driven split | The implementation-split type label plus the pointer, with no flag ([reentrancy.md](reentrancy.md)) |
| Automation | The "blocked by" dependencies ([ordering.md](ordering.md)) |
| Fold | `**Folded by:**` and the fold type label |

The `arcanum-split-issue.spec_flow` config key is only the **default answer** the split question pre-selects. It never records which flow a given issue took (see [Config keys](#config-keys)).

Rejected alternatives:

- **A human-readable note in the split parent's body.** Rejected because it would be a second canonical line the push guard would have to preserve, and no code reads it.
- **An explicit flow label or state-file entry.** Rejected because it duplicates derivable information and can drift from it, for example when a label is removed by hand.

This supersedes #938 implementation item 3, "Persist the choice per issue". #938's body is not edited, and under the precedence rule ([dialogue.md](dialogue.md)) this spec governs.

## Config keys

There are two keys, both registered in `shared/lib/config/keys.json`. Shell and native code read them identically through the config chain (local, then repo, then global, filtered by `tiers`).

| Key | Type | Values | Default | Tiers | `default_tier` |
| --- | --- | --- | --- | --- | --- |
| `arcanum-split-issue.spec_flow` | `enum` | `specs-first` (Flow A), `specs-inline` (Flow B), `none` (Flow C) | `none` | `global, repo, local` | `repo` |
| `arcanum-split-issue.ask_spec_flow` | `boolean` | | `true` | `global, repo, local` | `repo` |

### Semantics

- **`spec_flow`** is the answer the split's flow question pre-selects.
- **`ask_spec_flow`:**
  - `true`: the question is asked, with `spec_flow` pre-selected.
  - `false`: the question is skipped and `spec_flow` is applied silently. The split prints one line naming the applied flow and the tier it came from.
  - A full opt-out is `ask_spec_flow: false` with `spec_flow: none`.
- **Precedence over the keys.** The rules in [reentrancy.md](reentrancy.md) still apply, and neither key is consulted where they do:
  - a spec-driven split never asks the question;
  - a normal split of a pointer-carrying issue defaults to Flow C.
- **Registry defaults.** `KeyRegistryDefaults_spec` keeps both defaults equal to the code's own fallbacks.
- **Setup wizard.** A new `split` section has two prompts: "Default spec flow for splits" (`spec_flow`) and "Ask the spec-flow question on split" (`ask_spec_flow`).

### Repository split checklist

The repository split checklist (`docs/agents/arcanum-split-issue.md`) is **guidance only**.

- It may reword the question or add repository-specific guidance about when to choose each flow.
- It cannot opt out of the question or set its default. Both are config-only, so they stay deterministic and out of prose.
- This narrows #938 decision 12 ("override/opt-out"): opting out is `arcanum-split-issue.ask_spec_flow`. #938's body is not edited, and this spec governs.

### Compatibility and migration

- With no config set, the split asks the flow question with Flow C (`none`) pre-selected, so choosing the default keeps today's output.
- No migration writes either key. Unmigrated repositories get the registry defaults.
- No released checklist can opt out today, because the `next/003` opt-out wording is unreleased. The amended wording points repositories that want to opt out to `arcanum-split-issue.ask_spec_flow: false` (see [migration.md](migration.md)).

## The split's flow question

The question is asked by a **TTY-first master script** with a **Chat** escape and an `AskUserQuestion` fallback:

```bash
arcanum-split-issue/scripts/spec_flow_prompt.sh "$REPO_PATH"
```

### Engine

The script is **native-only**, because new entrypoints are native-only (`docs/agents/architecture/script-engine.md`, #680):

- a thin `*.sh` shim calling `engine_dispatch --native-only`;
- a `core/lib` command built on `core/lib/utils/io/TtyPrompt.js`;
- an entry in `arcanum/_lib/migration-status.json`;
- a bin-level routing spec instead of a shell/native parity test.

### What the script owns

- It reads `arcanum-split-issue.spec_flow` and `arcanum-split-issue.ask_spec_flow` through the config chain. No config logic lives in the skill's prose.
- With `ask_spec_flow=false` it does not prompt. It prints the resolved flow and its source.
- Otherwise it prompts on `/dev/tty` with the three flows plus **Chat**, with `spec_flow` pre-selected.

### Output contract

| Exit | Output | Meaning |
| --- | --- | --- |
| `0` | `FLOW=specs-first\|specs-inline\|none` and `SOURCE=prompt\|local\|repo\|global\|default` | The flow is decided. When the question was skipped, the skill prints one line naming the applied flow and its source. |
| `3` | `CHOICE=chat` | The flow becomes a topic of the open split dialogue. Whatever is agreed there is recorded in the draft, with no second prompt. |
| `4` | `FALLBACK=chat` and `DEFAULT=<spec_flow>` | No TTY. The skill asks once via `AskUserQuestion`, with the three flows (the default marked) plus **Chat**. A free-text "Other" answer is treated as Chat. |
| `1` | An error on stderr | The skill reports it and fails the split. There is no silent default. |
| `130` | None required | Interrupted (SIGINT). The skill treats it as a dismissal, not a failure. |

### When it runs

- At the start of the discuss step (`arcanum-split-issue/steps/discuss.md`), after reading the repository checklist and before any sub-issue is shaped, because the flow decides which issue types the split proposes.
- Any flow guidance from the checklist is shown in chat before the prompt.
- It is not called on resume when the local draft already records a flow (see [Flow choice persistence](#flow-choice-persistence)).
- It is never called where [reentrancy.md](reentrancy.md) fixes the flow: a spec-driven split, or a normal split of a pointer-carrying issue.

### Edge cases

- **Invalid `spec_flow`** (a value outside the enum, from a hand edit or typo): the script warns on stderr, naming the tier and the value, ignores the value and pre-selects `none`. It **always asks**, even with `ask_spec_flow=false`, so a guessed flow is never applied silently. Without a TTY, this means exit `4`.
- **Non-boolean `ask_spec_flow`:** a warning, then it counts as `true`.
- **`ask_spec_flow=false` with no TTY:** no prompt is needed. The script exits `0` with the configured flow, and there is no fallback.
- **Resume after a config change:** the flow recorded in the local draft wins, and the script is not called.
- **Dismissal** (EOF or Ctrl-D on the TTY, or a dismissed `AskUserQuestion`): the split ends as **declined**. A dismissal never applies the default.
- **TTY closed mid-prompt, or Ctrl-C (SIGINT):** a dismissal, so the question is declined. On SIGINT the script exits `130`, and the skills treat `130` as a dismissal, not a failure.
- **Resume conflict** (the local draft records Flow A or Flow B, but the issue has since gained a pointer): [reentrancy.md](reentrancy.md) wins. The split prints one line saying that the recorded flow is overridden and why, and updates the draft.

### Rejected alternatives

- **Chat only.** Rejected because it puts config resolution in prose, against the "Script-driven interaction" concern in `docs/agents/issue-enhancement.md`.
- **A config-only script with the question asked in chat.** Rejected because it makes the question a free-text selection.

## The resolver dialogue

The dialogue defined in [dialogue.md](dialogue.md) runs through **one shared TTY-first master script**, with an `AskUserQuestion` fallback, which also performs the deterministic actions:

```bash
arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <issue_id> --context discuss|plan|split
```

It lives in `arcanum/_lib` because `discuss-issue`, `plan-issue` and `arcanum-split-issue` all reference it.

### Engine

The script is **native-only**, with the same shape as the flow question's script (see [Engine](#engine)): a thin shim and a `core/lib` command built on `TtyPrompt.js`. The command calls the native resolver in-process. The spec's resolver is already a single native implementation ([resolver.md](resolver.md)), so a shell twin would have to call native anyway.

### Flow

1. It runs the resolver on the issue's pointer.
2. On `none` or `ready`, it does not prompt. It prints `STATE=none|ready` and, for `ready`, `HUB=` plus one `PART=` line per part, which the caller then reads.
3. On `not_ready`, it shows the contradiction message ("the issue declares a spec at `{path}` and …"), with the git evidence (the deletion commit, or "generation has not run yet") and the fold provenance footer when one is found. It then prompts on `/dev/tty` with exactly the options [dialogue.md](dialogue.md) defines for that `reason` and evidence, plus **Chat**. "Restore from `{commit}`" appears only when a deletion commit exists. "Update the pointer to `<new>`" appears only when the evidence carries `renamed_to`.

### Actions the script performs

- **Restore:** it checks out only the spec files from the parent of the deletion commit (the restore semantics in [resolver.md](resolver.md)), then re-runs the resolver and reports the new state. It writes only absent paths and never overwrites an existing file.
- **Fix the field** (`invalid` only): it reads the path on the TTY and validates it with the shared pointer parser and allowlist ([pointer.md](pointer.md)), re-asking on rejection and never writing a rejected path. It pushes the corrected body through the push guard with `--allow-pointer-change`, then re-runs the resolver.
- **Repoint** (only when the evidence carries `renamed_to`): it pushes the body, with the pointer updated to the new hub path, through the push guard with `--allow-pointer-change`, then re-runs the resolver.

Fix and Repoint are the only callers that pass `--allow-pointer-change` (see [guard.md](guard.md#pointer-changes)).

### Choices returned to the skill

- `write`, with `PATH=` the exact path the spec will use (from the issue in `missing`, or the path defined in the dialogue in `invalid`);
- `proceed`, which is session-only and never writes the issue, the pointer or any state file;
- `abort`.

### Output contract

| Exit | Output | Meaning |
| --- | --- | --- |
| `0` | `STATE=…`, and on `not_ready` also `CHOICE=write\|restore\|fix\|repoint\|proceed\|abort`, plus `PATH=` / `COMMIT=` where they apply (`repoint` carries `PATH=<new>`) | The state is resolved or a choice was made. After `restore`, `fix` or `repoint`, the post-action `STATE=` and `HUB=` / `PART=` lines follow. |
| `3` | `CHOICE=chat` | The user wants to talk it through. |
| `4` | `FALLBACK=chat`, the message lines, and one `OPTION=<choice>` line per option the TTY prompt would have shown | No TTY. The skill builds its single `AskUserQuestion` from exactly those options, so no option logic is duplicated in prose. |
| `2` | The rejection reason | A `--fix-path` value was rejected. The skill asks again. |
| `1` | An error on stderr | The script failed. |
| `130` | None required | Interrupted (SIGINT). The skill treats it as a dismissal, not a failure. |

Re-invocations after a chat answer:

- When the answer is restore, the skill re-invokes the script with `--restore <commit>`.
- When the answer is fix, the skill takes the path from the free-text answer and re-invokes the script with `--fix-path <p>`. The script validates the path as above.

### The split context

With `--context split`:

- "Proceed without the spec" is labelled "Run a normal split instead" and returns `CHOICE=normal_split`.
- The script also covers the **implementation-split label without a pointer** anomaly from [reentrancy.md](reentrancy.md) (add the pointer, run a normal split, or abort). "Add the pointer" uses the same validated-path input as Fix, and is pushed through the guard as an addition, not a change.

### Automation

`auto-plan-issue` calls the resolver directly and never calls this script. It never prompts, and on `not_ready` it fails explicitly, as in [dialogue.md](dialogue.md).

### Edge cases

- **Dismissal** (EOF or Ctrl-D on the TTY, or a dismissed `AskUserQuestion`): `CHOICE=abort`. A dismissal never proceeds without the spec.
- **TTY closed mid-prompt, or Ctrl-C (SIGINT):** a dismissal, so `CHOICE=abort`. On SIGINT the script exits `130`, and the skills treat `130` as a dismissal, not a failure.
- **Restore with some target paths already present** (`partial`, possibly with local edits to the hub): Restore writes only the absent paths and never overwrites an existing file.
- **`partial` with parts deleted in different commits:** the evidence is per missing part. The option offered is "Restore from `{latest deletion commit}`". Any part still missing after the re-run produces a new prompt.
- **A free-text "Other" answer** in the `AskUserQuestion` fallback is treated as Chat. The exception is the Fix flow, where the free text is the `--fix-path` value.
- **Terminal escape sequences** in issue-derived strings are stripped before display (see [Security and performance](#security-and-performance)).
- **A `--fix-path` rejected repeatedly** (exit `2` in a loop): there is no attempt cap. A human is answering, and Abort is always available.
- **Still `not_ready` after Restore, Fix or Repoint** (for example, a restored hub that lists missing parts, or a rename target that is itself `not_ready`): the resolver has re-run, the script asks again with the new state, and the user can always abort.
- **The Fix or Repoint push fails** (a guard refusal or a `gh` error): exit `1`. The issue is unchanged, and the resolver is not re-run.
- **After Chat (exit `3`):** Restore and Fix are carried out only by re-invoking the script with `--restore <commit>` or `--fix-path <p>`, never by the agent by hand. Repoint is likewise never carried out by hand. This spec does not name its re-invocation argument; the implementation issue defines it. Write, proceed and abort stay with the skill.
- **Restored files are left uncommitted.** The script prints one `RESTORED=<path>` line per file. `plan-issue` includes them in its plan commit. `discuss-issue` and the split, which stay repo-free, report them prominently, and the user commits them.

### Security and performance

- Every path the user types (Fix, Add the pointer) goes through the shared pointer parser and allowlist before any write.
- Every file read goes through the resolver.
- The script builds its menus from the resolver output, never from issue-body text.
- **Control characters are stripped.** C0 and C1 control characters, including ESC, are removed from every issue-derived string (`source_line`, paths) before it is shown on the TTY or emitted in message lines or `OPTION=` lines.
- No new performance rules apply.

### Rejected alternatives

- **Dual shell and native pairs**, like the split's existing `*_shell.sh` scripts. Rejected because the shell side would still need the native resolver, and every option menu would need byte-identical parity tests.
- **One generic `choice_prompt` primitive** (options and default in, `CHOICE=` out) driven by both skills. Rejected because it moves option and config logic back into skill prose.
- **Merging the flow question into `spec_dialogue`.** Rejected because it mixes config resolution with resolver states, which have different callers.
