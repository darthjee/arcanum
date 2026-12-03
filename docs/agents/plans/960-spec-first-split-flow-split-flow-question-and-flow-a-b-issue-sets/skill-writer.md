# Skill-writer Plan: Spec-first split flow: split flow question and Flow A/B issue sets

Main plan: [plan.md](plan.md)

## Shared contracts

You only **call** the three scripts. Their signatures, stdout and exit codes are in [plan.md → Shared contracts](plan.md#shared-contracts):

- `arcanum-split-issue/scripts/spec_flow_prompt.sh` (prompt mode, `--recorded`, `--set`);
- `arcanum-split-issue/scripts/spec_flow_draft.sh` (`suggest-hub`, `hub`, `type`, `check`);
- `arcanum-split-issue/scripts/spec_flow_link.sh`.

The skill prose never reads or writes `docs/agents/issues/<id>.split.json` directly, and never decides config, the pointer text, ordering or edges. Every `/dev/tty` call handles its exit-`4` `FALLBACK=chat` path with `AskUserQuestion` (`skill-reviewer` checks this).

You own the five templates under `arcanum-split-issue/templates/`. None of them contains the pointer line, because `spec_flow_draft.sh type` stamps it.

## Steps

- [01 — Issue templates](skill-writer/01-templates.md)
- [02 — Wire the flow question and hub path into discuss.md](skill-writer/02-discuss.md)
- [03 — Typed drafts and the shape check in split.md](skill-writer/03-split.md)
- [04 — Post-push linking in push.md, and SKILL.md](skill-writer/04-push-and-skill.md)

## Notes

- Out of scope (#967): skipping the question for a pointer-carrying parent or a spec-driven split, and the resume conflict (a recorded Flow A or Flow B on an issue that has since gained a pointer). Leave a hook only if it costs nothing. Do not implement the reentrancy rules.
- Flow C must keep today's prose path apart from the question itself. No `type` calls, no hub topic, and `spec_flow_link.sh` returns `STATUS=skipped`.
- The split **parent** draft never gets a pointer and never records the flow.
