# Create the spec hub

Create `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md`, following the pipeline-hub shape (see `docs/agents/specs.md`'s "Pipeline specs" section and the fixture at `core/spec/support/fixtures/arcanum-split-issue/spec-driven/specs.md`):

```markdown
# Spec: Auto-fix-all autonomous pipeline

- **Status:** Drafting
- **Origin:** #1014
- **Folded by:** the sub-issue of #1014 that carries the fold type label

## Goal

<One paragraph: auto-fix-all runs enhance -> discuss -> plan -> implement autonomously across a queue of issue ids, auto-advancing without a check-in; repo config only controls context-clearing, never whether to advance; a genuine blocker is written back onto the issue and the queue moves on.>

## Scope

<What the two parts below will cover, and a one-line note that the issue-entity/state refactor is a separate, external epic this work is blocked by, not part of this spec.>

## Parts

- [Autonomous flow](autonomous-flow.md)
- [Blocker handling](blocker-handling.md)

## Fold map

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope | `drop` |
| `autonomous-flow.md` | `docs/agents/architecture/auto-fix-all-pipeline.md` |
| `blocker-handling.md` | `docs/agents/architecture/issue-tags.md` |
```

Never write a literal issue number for `**Folded by:**` — the fold sub-issue's number is not known yet; keep the text exactly as shown (it names the sub-issue by its label, per the fold template's own convention).

## Files to Change

- `docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md` — new pipeline-spec hub, `Status: Drafting`, `Origin: #1014`, with the Parts list and the Fold map above.
