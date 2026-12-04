# auto-plan-issue: resolve the spec

In `auto-plan-issue/steps/run.md`, add a "Resolve the spec" sub-step at the end of Step 1, reached only when `PLAN_EXISTS=false` (the "plan already exists" exit plans nothing and stays unchanged).

- Run `../arcanum/_lib/spec_resolve.sh "$REPO_PATH" <id>` (resolved relative to the skill folder). Never call `spec_dialogue.sh` here: its no-TTY fallback asks the user.
- **Exit 1**: **fail with** `resolve spec` and the error (no `spec not ready:` prefix).
- **`STATE=none`**: continue silently (today's behaviour).
- **`STATE=ready`**: read the `HUB=` file, then every `PART=` file in order, before Step 2's exploration. Keep the hub path and the sections relied on for the plan (step 04). Record every `WARNING=` line for the plan's Notes.
- **`STATE=not_ready`**:
  - with `SPEC_PROCEED=true` in the invocation: continue without the spec and record "planned without the declared spec at `<path>` by user choice in discuss-issue" for the plan's Notes;
  - otherwise **fail with** `resolve spec`, summary `spec not ready: <REASON> at <path>; <MESSAGE>` (the path from `SOURCE_LINE=`'s link; `MESSAGE=` already carries "generation has not run yet" / the deletion commit).
- Document the new `SPEC_PROCEED=true` invocation flag next to `NESTED=true` at the top of `run.md`.
- Precedence rule: add to Step 2/Step 4 prose that the spec wins on technical detail silently, and that a **scope** divergence (the spec requires work the issue excludes, or the issue asks for something the spec rules out) makes the run **fail with** `resolve spec`, summary `spec scope divergence: <one line>`. Detail differences never fail.
- Restored files never occur here (no dialogue).

## Files to Change
- `auto-plan-issue/steps/run.md` — the sub-step, the flag, the failure summaries.
- `auto-plan-issue/steps/explore_codebase.md` — note that, when a spec was read, exploration starts from it.
