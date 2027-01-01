# Spec Dialogue (shared caller step)

This step owns the caller side of the spec-first resolver dialogue for every context. `discuss-issue`, `plan-issue` and `arcanum-split-issue` link here instead of restating it. The script owns the options, the menu and the actions. This step only relays its output and answers its fallbacks. Never duplicate option logic here: options come only from the script's output.

The caller supplies `REPO_PATH` (already resolved, see [Repo Path Threading](../../docs/agents/architecture/repo-path-threading.md)), the issue `<id>` and the context.

## 1. Invoke

First run (resolve the path relative to this file's directory):

```bash
../../arcanum/_lib/capability_check.sh "$REPO_PATH" discuss-issue user.choice
```

On a non-zero exit, do not invoke the dialogue: relay the `DIAGNOSTIC=` lines (or the error) and hand the caller its exit `1` path.

```bash
../../arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <id> --context <discuss|plan|split>
```

> Resolve `../../arcanum/_lib/spec_dialogue.sh` relative to this file's directory.

- `--context` is `discuss`, `plan` or `split`, chosen by the caller.
- With the `split` context, the caller adds `--implementation-split` when its label check finds the implementation-split type label on the issue.

Read stdout as `KEY=value` lines and branch on the exit code.

## 2. Exit `0` — resolved or a choice was made

Read `STATE=`.

- **`ready`**: hand the `HUB=` line and the `PART=` lines (in order) back to the caller. The caller reads the hub, then its parts.
- **`none`**: nothing applies, unless a `CHOICE=` line is present (see below).
- **Anything with a `CHOICE=`**: hand `CHOICE=` back to the caller, with its `PATH=` or `COMMIT=` when present. This step does not decide what `write`, `proceed`, `normal_split` or `abort` mean. The caller does.
- **`RESTORED=<path>` lines**: always relay them prominently to the user, and say that those files are written but **uncommitted**.

After `restore`, `fix`, `repoint` or `add_pointer`, the output also carries the post-action `STATE=`, `HUB=` and `PART=` lines. Hand those back too.

## 3. Exit `3` — Chat

The user picked Chat (`CHOICE=chat`). Talk it through with the user in chat.

Restore, Fix, Repoint and Add the pointer are never carried out by hand. They happen only by re-invoking the script with the matching flag:

- `--restore <commit>`
- `--fix-path <p>`
- `--repoint`
- `--add-pointer-path <p>`

Write, proceed, normal split and abort stay with the caller.

## 4. Exit `4` — no TTY (`FALLBACK=chat`)

1. Show the `MESSAGE=` lines to the user.
2. Ask one `AskUserQuestion` built **only** from the `OPTION=` lines, in the order given. Map each choice id one-to-one to a label (for example `write` to "Write the spec", `abort` to "Abort", `chat` to "Chat"). Do not add, drop or reorder options.
3. Map the answer:

| Answer | Action |
| --- | --- |
| `restore` | re-invoke with `--restore <COMMIT>`, using the `COMMIT=` line |
| `repoint` | re-invoke with `--repoint` |
| `fix` or `add_pointer` | ask the user for the path, then re-invoke with `--fix-path <p>` or `--add-pointer-path <p>` |
| `chat` | handle as exit `3` |
| anything else (`write`, `proceed`, `normal_split`, `abort`) | hand the matching choice back to the caller |

- A free-text "Other" answer counts as Chat, except when the pending question is the path for Fix or Add the pointer, where the text is the path.
- A dismissed `AskUserQuestion` counts as `abort`.

When re-invoking, keep the same `--context` and `--implementation-split` flags, and add exactly one action flag.

## 5. Exit `2` — rejected action flag

The output has `REJECTED=<reason>`. Show the reason and ask the user for the path again, then re-invoke. There is no attempt cap, and Abort is always available to the user.

## 6. Exit `130` — dismissal

This is a dismissal, so treat it as `abort`, not as a failure.

## 7. Exit `1` — error

Relay stderr to the user. The caller fails its own step.
