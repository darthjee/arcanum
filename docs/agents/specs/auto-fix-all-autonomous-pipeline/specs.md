# Spec: Auto-fix-all autonomous pipeline

- **Status:** Drafting
- **Origin:** #1014
- **Folded by:** the sub-issue of #1014 that carries the fold type label

## Goal

`auto-fix-all` runs the enhance → discuss → plan → implement pipeline autonomously across a queue of issue ids. Each step auto-advances without a check-in; repo config only controls context-clearing, never whether to advance. A genuine blocker is written back onto the issue and the queue moves on instead of halting.

## Scope

The two parts below cover the autonomous flow (auto-resolution semantics, context-clear config, resume-from-phase and the wrapper decision) and blocker handling (flagging, re-queuing and queue interaction). The issue-entity/state refactor is a separate, external epic that this work is blocked by, and is not part of this spec.

## Parts

- [Autonomous flow](autonomous-flow.md)
- [Blocker handling](blocker-handling.md)

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope | `drop` |
| `autonomous-flow.md` | `docs/agents/architecture/auto-fix-all-pipeline.md` |
| `blocker-handling.md` | `docs/agents/architecture/issue-tags.md` |
