**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Context

The pipeline needs a discuss stage that runs with no user prompt.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [autonomous-flow.md#what-gets-auto-resolved](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-gets-auto-resolved), [autonomous-flow.md#how-the-best-option-is-picked](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#how-the-best-option-is-picked), [autonomous-flow.md#what-counts-as-a-genuine-blocker](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-counts-as-a-genuine-blocker), [autonomous-flow.md#wrapper-design](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design)

## What to do

- Add `auto-discuss-issue` (`SKILL.md` plus `steps/run.md`, invoked as `<id>`, top-level or `NESTED=true`), reusing the existing drafting steps.
- Answer clarifying questions by the spec's criteria, assume comprehension, and continue only when the spec dialogue is `ready` or `none`; anything else is a blocker.
- End with `OUTCOME=done`, or `OUTCOME=needs-input` with the questions.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- No user prompt and no next-step offer on any path.
- Ends the issue as `Refined`, with the same push guard as `discuss-issue`, never splits or spawns issues.
- Interactive `discuss-issue` behaves as before.

## Dependencies

Blocked by the blocking-questions section writer and the `auto-enhance-issue` skill (shared decision rules).

## Solution

### Files and structure

- New folder `auto-discuss-issue/` with `SKILL.md` and `steps/run.md`, and no new script.
- `SKILL.md` mirrors `auto-enhance-issue/SKILL.md`: spawn the architect, forward `REPO_PATH` and `NESTED=true`, relay the report, the `QUESTION=` lines and the `OUTCOME=` line verbatim.
- `steps/run.md` references the other skills' step files by section, with overrides, instead of copying them:
  - decision rules: `auto-enhance-issue/steps/decision_rules.md`, used where it is;
  - resuming blocking questions and refreshing the draft: Steps 2 and 3 of `auto-enhance-issue/steps/run.md`;
  - drafting: sections 2, 3, 4 and 6 and "Push to GitHub" of `discuss-issue/steps/discuss_and_save.md`.
- No file under `discuss-issue/` changes.

### Flow

1. Parse the id and run `resolve_and_fetch.sh`. There is no start label: discuss has no in-progress label. Issue labels never decide whether to run.
2. Resume blocking questions. New questions use stage `discuss`; carried ones keep their own `stage` and `pr`.
3. Refresh the draft from the live issue body (an empty body is never pushed as `null`).
4. Resolve the spec with `spec_resolve.sh`, never `spec_dialogue.sh`: `none` continues, `ready` reads the hub and its parts, `not_ready` is a blocker. A scope contradiction between spec and issue is a blocker; on technical detail the spec wins.
5. Draft the body, investigating the codebase when useful (section 3, including specialist or `Explore` agents, used read-only).
6. Generate the clarifying questions once, including the owner of any new root folder, and answer each one by the decision rules. Record the choices under `## Autonomous decisions`.
7. Assume comprehension (`confirm.sh` is not called), push, then run `mark-refined`.

### Drafting

`run.md` writes the draft file directly, using the section names of the issue template, and does not call `render_issue.sh`: that would pass author-controlled text as shell arguments in an unattended run. All existing content is preserved, including the `**Spec hub:**` line, `**Implements:**` links, acceptance criteria, `## Autonomous decisions` and `## Follow-ups`.

### Finish

- Same shape as `auto-enhance-issue`: partial decisions are pushed on a blocker (without `mark-refined`), the draft is never committed and is deleted (or restored if tracked), the working tree is released, and `finish_report.sh --skill auto-discuss-issue` runs, with `--nested` when nested.
- The `needs input` questions are printed as `QUESTION={"stage": "discuss", "question": "..."}` lines, followed by `OUTCOME=needs-input`. Success ends with `OUTCOME=done`.
- A failed `mark-refined` does not fail the run (as with `mark-created` in `auto-enhance-issue`): it ends `done` and reports no label change.
- The skill never adds `Needs Input` and never writes new blockers into the body: the caller does both. The only write of questions is writing back unanswered ones on resume.

### Documentation

- `README.md`: add the skill row.
- `docs/agents/architecture/skill-finish.md`: add `auto-discuss-issue` wherever `auto-enhance-issue` is listed (next step: none).
- `docs/agents/tag-mutations.md`: regenerate with `scripts/generate_tags_table.sh`.
- `.claude/agents/architect.md`: add it to the list of orchestration skills.

## Autonomous decisions

- **Scope boundaries:** only the new skill and its docs; queue wiring, the `Needs Input` label and resume-from-phase stay in their own issues (hub and split in #1018).
- **Alternative solutions:** reference the existing step files by section; rejected copying them or adding an autonomous flag to `discuss-issue` (the hub's wrapper design).
- **Shared decision rules location:** leave `decision_rules.md` in `auto-enhance-issue/steps/` (assumption: smallest change, and cross-skill references are already used).
- **Specialist investigation:** allowed, read-only (assumption: keeps parity with `discuss-issue` drafting).
- **Clarifying questions:** one generation pass, no repeat loop (assumption: matches the single checklist walk in enhance and guarantees termination).
- **Edge cases:** empty body, unready spec, unanswered questions on resume, stale local draft, dirty working tree and failed push are handled as in `auto-enhance-issue`; an issue too large for one PR is a blocker.
- **Backward compatibility:** interactive `discuss-issue` is untouched.
- **Testing strategy:** markdown only, so no new unit tests; verify with a `skill-reviewer` pass and a run on a real issue.
- **Performance and security:** comments are read only through `trusted_comments.sh`, the title is passed single-quoted, `--allow-pointer-change` is never passed, and no prompting script is called.
- **Migration needed:** not applicable (a new skill changes no per-repo file or config).
- **Script-driven interaction:** not applicable (the skill never prompts).
- **New root-level folder:** `auto-discuss-issue/` is owned by `skill-writer`, per the hub's wrapper design.
- **Dependencies:** both blockers (#1027, #1028) are merged.
