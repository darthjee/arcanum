# Plan: Spec-first split flow: shared spec dialogue (spec_dialogue)

Issue: [962-spec-first-split-flow-shared-spec-dialogue-spec-dialogue.md](../../issues/962-spec-first-split-flow-shared-spec-dialogue-spec-dialogue.md)

## Overview
Build the shared resolver dialogue `arcanum/_lib/spec_dialogue.sh`, a native-only, TTY-first master script, and the one shared skill step that drives it.

- On `not_ready`, it shows the options from `dialogue.md` and carries out Restore, Fix, Repoint and Add the pointer itself. It reuses the shipped `SpecResolver`, `SpecRestore`, `SpecHubPointer` and `SpecPushGuard` in-process.
- Callers (#963, #967) only link to `discuss-issue/steps/spec_dialogue.md`.

The spec sections are the source of truth: `interaction.md` → "The resolver dialogue", and `dialogue.md` → Options and Rules. The issue's Solution section settles the points the spec leaves open.

## Agents involved

- [node](node.md): the `spec-dialogue` command, its registry entry and its specs.
- [scripter](scripter.md): the shim `arcanum/_lib/spec_dialogue.sh`, the `migration-status.json` entry and the script-engine docs.
- [skill-writer](skill-writer.md): the shared caller step `discuss-issue/steps/spec_dialogue.md`.

## Shared contracts

### Command and shim
- The registry key in `core/lib/core/commands.js` is `spec-dialogue`: module `commands/shared/SpecDialogue.js`, method `run`, `context: 'repo'`.
- The status in `arcanum/_lib/migration-status.json` is `"spec-dialogue": "host-only"`, because the command needs `/dev/tty` and never runs in the container, like `next-step-prompt`.
- The shim is `arcanum/_lib/spec_dialogue.sh <repo_path> <issue_id> --context discuss|plan|split [flags]`. It calls `engine_dispatch "$REPO_PATH" spec-dialogue "" --native-only --needs=global-config,gitconfig,gh HOME -- "$REPO_PATH" "$@"`, mirroring `spec_resolve.sh`. It passes stdout and the exit code through unchanged.

### Flags
They are accepted in any order after `<issue_id>`:

- `--context discuss|plan|split` (required);
- `--implementation-split` (only with `--context split`): the issue carries the implementation-split type label;
- `--restore <commit>`: accepted only when `<commit>` equals a deletion commit in the fresh resolver evidence, otherwise exit `2`;
- `--fix-path <p>` (only when the reason is `invalid`): validated with `SpecHubPointer`, exit `2` on rejection;
- `--repoint`, with no value: the target is taken from the fresh evidence's `renamed_to`, exit `2` when there is none;
- `--add-pointer-path <p>` (only for the split anomaly): validated like Fix, exit `2` on rejection.

At most one action flag (`--restore`, `--fix-path`, `--repoint`, `--add-pointer-path`) per call. An action flag runs that action without prompting, then re-resolves and prompts again if the state is still `not_ready`.

### Output lines (stdout, `KEY=value`)
Every issue-derived value has its C0/C1 control characters stripped, and newlines are replaced with spaces.

- **`none` / `ready`:** `STATE=none`, or `STATE=ready`, `HUB=<hub>` and one `PART=<part>` per part in `## Parts` order. No prompt.
- **`not_ready`, choice made:** `STATE=not_ready`, `REASON=missing|partial|invalid`, `CHOICE=<choice>`, plus:
  - `PATH=` for `write`, `fix`, `repoint` and `add_pointer`;
  - `COMMIT=` for `restore`.
- **After `restore`:** one `RESTORED=<path>` per written file.
- **After `restore`, `fix`, `repoint` or `add_pointer`:** the post-action `STATE=`, `HUB=` and `PART=` lines follow, from the re-run resolver. If the new state is `not_ready` again, the script prompts again instead of returning, and returns only once a terminal choice is made.
- **The anomaly (`--context split --implementation-split` and no pointer):** `STATE=none` and `CHOICE=add_pointer|normal_split|abort`.

**Choices:** `write`, `restore`, `fix`, `repoint`, `proceed` (discuss and plan contexts), `normal_split` (split context, replacing `proceed`), `add_pointer`, `abort`.

**Option sets** (`OPTION=` order on exit `4`, and TTY menu order):

| Case | Options |
| --- | --- |
| `missing` / `partial` | `write`, `restore` (only with a deletion commit; for `partial`, the latest one), `repoint` (only with `renamed_to`, and then never `restore`), `proceed` or `normal_split`, `abort`, `chat` |
| `invalid` | `fix`, `proceed` or `normal_split`, `abort`, `chat` |
| anomaly | `add_pointer`, `normal_split`, `abort`, `chat` |

### Exit codes

| Exit | Output | Meaning |
| --- | --- | --- |
| `0` | the lines above | resolved, or a choice was made |
| `3` | `CHOICE=chat` | the user picked Chat |
| `4` | `FALLBACK=chat`, then `STATE=`, `REASON=`, one `MESSAGE=` line per message line (the contradiction verdict and the fold provenance footer), `COMMIT=` / `PATH=` when Restore or Repoint is offered, and one `OPTION=<choice>` per option above, in order | no TTY |
| `2` | `REJECTED=<reason>` | an action flag was rejected (`--fix-path` or `--add-pointer-path` invalid, `--restore` commit not in evidence, `--repoint` without `renamed_to`) |
| `1` | an error on stderr | usage error, failed fetch, guard refusal, `gh` error, restore failure; the issue is unchanged and the resolver is not re-run |
| `130` | nothing | SIGINT |

- **Dismissal:** EOF or Ctrl-D on the TTY, or the TTY closing mid-prompt, gives `CHOICE=abort` with exit `0`.
- **Free-text paths on the TTY:** Fix and Add the pointer read the path on the TTY in the same run. A rejected path re-asks on the TTY with no attempt cap, and is never written. Exit `2` only happens on re-invocation flags.
