# Plan templates record the spec

When a spec was read, the plan must carry it, because `auto-fix-issue` does not call the resolver (#939).

In both templates, add to `## Context` (and to `plan.md`'s `## Overview` for split plans):
- a `Spec:` line linking the hub;
- per step (or per agent file), the hub/part sections it relies on;
- one line: "The spec wins on technical detail; the issue on scope."

Add to `## Notes`: every resolver `WARNING=` and, when planned under `SPEC_PROCEED`, the "planned without the declared spec" note.

## Files to Change
- `auto-plan-issue/steps/write_plan.md` — Case A1/A2/B templates.
- `plan-issue/steps/write_and_confirm.md` — its plan template.
