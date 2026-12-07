# Spec context in dispatch instructions

`auto-fix-issue/steps/dispatch_agents.md`:

- Add a "Spec context" subsection under "Instruction to each specialist agent". When `HUB` (from Step 2b in `run.md`) is non-empty, append a spec block to both the "Inline plan" and "Split plan" instructions. When `HUB` is empty, append nothing. The block contains:
  - the literal repo-relative hub path and every `PART` path (substituted as text, like `<repo_path>`);
  - "read the hub in full, then each part that your plan's files or steps touch, judged from the hub's description of that part; when in doubt, read the part";
  - the precedence rule: the spec wins on technical detail, so follow it over the plan and record each difference as a `Spec over plan: <what the plan said> -> <what the spec says, and what was done>` line in the `<optional body>` of `commit_change.sh`. The issue and plan win on scope: if the plan requires work the spec rules out, or the spec requires work the plan excludes, do not commit that work. Report blocked with a single-line reason, `spec scope divergence: <description>`.
- In the paragraph about the architect implementing an unowned plan, say that the same spec context and precedence apply to the architect's own work.

## Files to Change
- `auto-fix-issue/steps/dispatch_agents.md`: the spec context block, and the unowned-plan note.
