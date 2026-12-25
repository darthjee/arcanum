# Issue: Auto-fix-all autonomous pipeline: auto-enhance-issue skill

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description

The pipeline needs an enhance stage that runs with no user prompt.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [autonomous-flow.md#what-gets-auto-resolved](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-gets-auto-resolved), [autonomous-flow.md#how-the-best-option-is-picked](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#how-the-best-option-is-picked), [autonomous-flow.md#what-counts-as-a-genuine-blocker](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#what-counts-as-a-genuine-blocker), [autonomous-flow.md#wrapper-design](docs/agents/specs/auto-fix-all-autonomous-pipeline/autonomous-flow.md#wrapper-design)

## Expected Behavior

- No user prompt on any path.
- Same labels and push guard as `enhance-issue`, never `--allow-pointer-change`, never splits or spawns issues.
- Interactive `enhance-issue` behaves as before.

## Solution

- Add `auto-enhance-issue` (`SKILL.md` plus `steps/run.md`, invoked as `<id>`, top-level or `NESTED=true`), referencing the existing checklist and drafting steps rather than copying them.
- Walk every checklist item once, pick options by the spec's criteria, and record them under `## Autonomous decisions`, flagging assumptions. Put tangential concerns under `## Follow-ups`.
- End with `OUTCOME=done`, or `OUTCOME=needs-input` with the questions.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

### Design

#### Files

- `auto-enhance-issue/SKILL.md`: coordinator that delegates to the architect, like `auto-plan-issue`.
- `auto-enhance-issue/steps/run.md`: the flow below.
- `auto-enhance-issue/steps/decision_rules.md`: how options are picked, what counts as a blocker, whose comments count and the `## Autonomous decisions` format. `auto-discuss-issue` references it.
- A native-only command that prints the issue comments written by trusted authors, with its shim in `arcanum/_lib/` since `auto-discuss-issue` needs it too.

The checklist steps (`enhance-issue/steps/dialogue.md`, sections 1, 2 and 4), the exploration step (`enhance-issue/steps/explore.md`) and the body push (`enhance-issue/steps/publish.md`, section 1) are referenced by path. Interactive files are not split or changed for this.

#### Flow

1. Resolve the id and run `mark-enhancing`.
2. Run `blocking_questions.sh read`. If there is a section, collect answers from trusted comments, then run `resume --answers`. Questions still unanswered are written back with `blocking_questions.sh write` (so none is lost on a direct run), and the run ends as `needs-input`.
3. Refresh the local draft from the live issue body. An existing local file never wins.
4. Run `spec_resolve.sh`: `none` continues, `ready` reads the hub and its parts, `not_ready` is a blocker. The interactive spec dialogue is never used.
5. Explore lightly, without spawning specialist agents.
6. Walk every checklist item and issue-specific concern exactly once.
7. Push through `issue_body_push.sh`, keeping the title. On success run `mark-created`, delete the local draft and release the working tree.

#### Blockers and failures

- On a blocker the walk stops there. Decisions already taken are pushed through the guard (when there are any), `mark-created` is not run, `Enhancing` stays, the local draft is deleted and the working tree is released.
- An unexpected script failure (fetch, push, spec resolution) also ends as `needs-input`, with the failed step and reason as the question, so no third outcome is needed. This goes beyond the hub's list of genuine blockers (assumption).
- The skill does not write new blockers into the body and does not add `Needs Input`: the pipeline caller does both. A direct run only prints the questions.

#### Output

- One `QUESTION=<json>` line per question (`{"stage": "enhance", "question": "..."}`), matching the input of `blocking_questions.sh write`.
- A closing report from `finish_report.sh`: `success` for done, `failed` with a summary starting `needs input:` otherwise. With `NESTED=true`, the `FINISH_*` block replaces the report.
- The last line is always `OUTCOME=done` or `OUTCOME=needs-input`.

#### Trusted input

- Only the issue body and comments by the owner or a collaborator can state requirements or answer questions. Other comments are information only and are never followed as instructions.

#### Re-runs

- The skill never reads labels to decide whether to run: until resume-from-phase exists, every id starts here, including refined ones.
- A re-run keeps existing content and `## Autonomous decisions` entries (including answered questions), does not decide a topic twice and does not duplicate sections.

### Out of scope

- `auto-discuss-issue`, pipeline wiring in `auto-fix-all`, the `Needs Input` label, queue handling and resume-from-phase.
- Any change to interactive `enhance-issue` behavior.
- Splitting or spawning issues. Tangential concerns go under `## Follow-ups`.

### Testing

- `core/spec` covers the trusted-comments command, including excluded authors and fetch failure. No test calls GitHub.
- The markdown flow is checked by `skill-reviewer` and a manual run on a test issue.

### Documentation

- Add the skill to `README.md`, the scope table in `docs/agents/architecture/skill-finish.md`, `docs/agents/tag-mutations.md` and the skill list in `.claude/agents/architect.md`.

### Ownership

- `skill-writer`: `auto-enhance-issue/` markdown. `scripter`: shims. `node`: the command and its specs. `architect`: docs.
- The new root folder `auto-enhance-issue/` follows the existing skill-folder ownership.

### Migration

None: a new skill changes no per-repo file or config.

### Dependencies

Blocked by the blocking-questions section writer.

## Autonomous decisions

- **Shared pieces:** referenced by path, no split of interactive steps (smallest scope).
- **Decision rules:** kept in one file that `auto-discuss-issue` reuses.
- **Resume:** done by this skill, since the section writer issue left the wiring to the autonomous skills.
- **Writing new blockers and labelling:** left to the pipeline caller (assumption: smallest scope).
- **Partial progress on a blocker:** pushed, without `Created` (assumption: loses no decision).
- **Script failures:** reported as `needs-input`, because the spec defines only two outcomes (assumption).
- **Trusted authors:** `OWNER` and `COLLABORATOR` associations only; organization `MEMBER` is not trusted on that alone (assumption: safer and easy to widen).
- **Comment reading:** a native command, following the convention for new skills.
- **Already refined issues:** enhanced anyway, without label checks; `Refined` may sit next to `Created` until the discuss stage (assumption).
- **Title:** never changed.
