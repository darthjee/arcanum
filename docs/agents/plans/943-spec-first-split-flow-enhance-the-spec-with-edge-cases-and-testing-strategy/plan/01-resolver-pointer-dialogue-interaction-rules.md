# Write the resolver, pointer, dialogue and interaction rules

Write the behaviour-changing decisions from the issue's "Edge cases: resolver" and "Edge cases: interaction" tables normatively into their owning parts.

**`pointer.md`**, in the `## Parser` section (and a cross-reference from `## Placement`, which already covers the second-pointer warning):

- The shared parser skips pointer lines inside fenced code blocks (```` ``` ```` and `~~~`). The resolver and the push guard therefore both ignore them. Example pointers inside a fence in an issue body never make an issue `invalid`.
- Indented code and `> ` quotes already fail the `^` anchor. State this so the reader does not wonder.
- A pointer path that is not a hub shape (for example `.../<topic>/flows.md`) or is not canonical (`./`, `//`, a trailing `/`) is `invalid`, with no normalisation.
- Trailing text after the link on the pointer line is `invalid`.

**`resolver.md`:**

- `## Part paths`: only links under the hub's `## Parts` heading are parts. Links elsewhere in the hub are ignored. A single-file hub has no `## Parts`, so `parts[]` is empty. A part that is a directory or not `.md` is `invalid`. A part listed twice is deduplicated silently.
- A new symlink rule (under `## Properties` or `## Part paths`): the resolver `lstat`s every path it would read (the hub, each part, the topic directory) and returns `invalid` on any symlink. There is no realpath-containment exception.
- `## Git evidence for missing`:
  - Existence is checked on the working tree. Git is used only for evidence, so an uncommitted spec is `ready`.
  - A shallow clone, or git being unavailable, gives `missing` with `history: unknown`. It never gives "generation has not run yet", and Restore is not offered.
  - A rename (`git log -M --diff-filter=R`) gives `missing` with `renamed_to: <new hub path>` instead of a plain deletion.
- `## Output shape`: document the evidence fields (`history: none|deleted|unknown`, the deletion commit, `renamed_to`) the rules above introduce. Keep the shape otherwise stable.

**`dialogue.md`**, under `## Options`: add a rename case. When the evidence carries `renamed_to`, offer **"Update the pointer to `<new>`"** (Repoint). It is pushed through the guard with `--allow-pointer-change`, like Fix. Update the Fix bullet so it no longer says Fix is the *only* caller that passes the override: there are now two, Fix and Repoint.

**`interaction.md`:**

- `### Flow` / `### Actions the script performs` under "The resolver dialogue": add the Repoint action.
- `### Output contract`: add `repoint` to the `CHOICE=` enum, with `PATH=<new>`. Change "the only caller that passes it" to name both Fix and Repoint.
- `### Edge cases` under "The resolver dialogue", plus the split's flow question's `### Edge cases` for row 1, gains interaction rows 1 to 8:
  1. A TTY closed mid-prompt or Ctrl-C (SIGINT) is a dismissal (`CHOICE=abort` for the dialogue, declined for the flow question). On SIGINT the script exits `130`, and the skills treat `130` as a dismissal, not a failure. Add `130` to both output contract tables.
  2. Restore writes only absent paths and never overwrites an existing file.
  3. In `partial`, the evidence is per missing part. The option is "Restore from `{latest deletion commit}`". Any part still missing after the re-run prompts again.
  4. A free-text "Other" answer in the `AskUserQuestion` fallback is Chat, except in the Fix flow, where it is the `--fix-path` value.
  5. Control-character sanitising (see Security below).
  6. No attempt cap on repeated `--fix-path` rejections (exit `2`).
  7. Resume conflict: the draft records Flow A/B but the issue has since gained a pointer. `reentrancy.md` wins. The split prints one line saying the recorded flow is overridden and why, and updates the draft.
  8. Repoint to a path that is itself `not_ready`: the resolver re-runs after the push and the new state prompts again, as after Fix.
- `### Security and performance`: add the sanitiser. C0/C1 control characters, including ESC, are stripped from every issue-derived string (`source_line`, paths) before it is shown on the TTY or emitted as message or `OPTION=` lines.

Keep rows that the issue marks "already in `<part>`" as they are. Verify the existing text, and only add a cross-reference if one is missing.

## Files to Change

- `docs/agents/specs/spec-first-split-flow/pointer.md`: fenced-block skip, non-canonical and non-hub paths, trailing text.
- `docs/agents/specs/spec-first-split-flow/resolver.md`: symlinks, `## Parts`-only discovery, part shape and dedup, working-tree existence, `history: unknown`, `renamed_to`, output-shape evidence fields.
- `docs/agents/specs/spec-first-split-flow/dialogue.md`: the Repoint option, and two override callers.
- `docs/agents/specs/spec-first-split-flow/interaction.md`: Repoint action, `CHOICE=repoint`, exit `130`, interaction rows 1 to 8, control-character sanitiser.
