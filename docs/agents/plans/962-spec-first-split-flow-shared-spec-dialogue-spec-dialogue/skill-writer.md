# Skill-writer Plan: Spec-first split flow: shared spec dialogue (spec_dialogue)

Main plan: [plan.md](plan.md)

## Shared contracts

- **Rely on:** the shim invocation, flags, output lines, option sets and exit codes in [plan.md → Shared contracts](plan.md#shared-contracts).
- **Produce:** `discuss-issue/steps/spec_dialogue.md`. #963 (`discuss-issue`, `plan-issue`) and #967 (`arcanum-split-issue`) link to it through a cross-skill reference instead of restating its logic.

## Implementation Steps

### Step 1 — Write the shared caller step
Write `discuss-issue/steps/spec_dialogue.md`. It owns the caller side of the dialogue for every context and covers:

- **Invocation:** `../../arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <id> --context <discuss|plan|split> [--implementation-split]`, resolved relative to the step file. The caller passes the context, and the split adds `--implementation-split` when its label check finds the label (#967).
- **Exit `0`:**
  - Read `STATE=`.
  - On `ready`, hand the `HUB=` / `PART=` list back to the caller, which reads the hub and then its parts.
  - On `none`, nothing applies.
  - Otherwise hand `CHOICE=` back to the caller with its `PATH=`. The caller decides what `write`, `proceed`, `normal_split` and `abort` mean, so this step does not.
  - Always relay `RESTORED=` paths prominently, saying that they are uncommitted.
- **Exit `3`** (`CHOICE=chat`): talk it through in chat. Restore, Fix, Repoint and Add the pointer are never carried out by hand. They happen only by re-invoking with `--restore <commit>`, `--fix-path <p>`, `--repoint` or `--add-pointer-path <p>`. Write, proceed, normal split and abort stay with the caller.
- **Exit `4`** (`FALLBACK=chat`): show the `MESSAGE=` lines. Ask one `AskUserQuestion` built only from the `OPTION=` lines, in order, with labels mapped one-to-one from the choice ids. Map the answer:
  - `restore` → re-invoke with `--restore <COMMIT>`;
  - `repoint` → `--repoint`;
  - `fix` / `add_pointer` → ask for the path, then `--fix-path` / `--add-pointer-path`;
  - `chat` → as exit `3`;
  - otherwise → the matching choice.

  A free-text "Other" answer counts as Chat, except when the pending question is the Fix or Add-the-pointer path, where the text is the path. A dismissed `AskUserQuestion` counts as `abort`.
- **Exit `2`** (`REJECTED=`): show the reason and ask for the path again. There is no attempt cap, and Abort is always available.
- **Exit `130`:** a dismissal, so `abort`, not a failure.
- **Exit `1`:** relay stderr. The caller fails its own step.

Never duplicate option logic. Options come only from the script's output.

### Step 2 — Cross-reference
- Add a short pointer to the new step in `docs/agents/architecture/cross-skill-references.md`'s list of examples, naming its future callers: `plan-issue` and `arcanum-split-issue` via #963 and #967.
- Do **not** wire the step into `discuss_and_save.md`, `plan-issue` or `arcanum-split-issue` here. That is #963 and #967's scope.

## Files to Change
- `discuss-issue/steps/spec_dialogue.md` — new: the shared caller step.
- `docs/agents/architecture/cross-skill-references.md` — reference the shared step.

## Notes
- Run the `skill-reviewer` checks mentally: no complex inline bash, and every exit-`4` path has its `AskUserQuestion` fallback.
- The step is not reachable from any skill until #963 and #967 land. That is expected.
