# Issue: Auto-fix-all autonomous pipeline: write the spec (generation)

**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Description
Parent issue #1014 overhauls `auto-fix-all` into a fully autonomous enhance → discuss → plan → implement pipeline across a queue of issue ids: each step auto-advances without a check-in, repo config only controls context-clearing (never whether to advance), and a genuine blocker gets written back onto the issue and the queue moves on instead of halting.

This issue generates the spec for #1014, at the path named in the pointer above. It is the first sub-issue of the Flow A split.

## Solution

Create the hub and its parts at the pointer path. Split the spec into exactly two parts, each owned by one of the two enhancement sub-issues of #1014:

- `autonomous-flow.md` — the enhance/discuss auto-resolution semantics, the config's context-clear-only role (never whether to advance), resume-from-phase, and the `auto-enhance-issue`/`auto-discuss-issue` wrapper decision. Refined by the "autonomous enhance/discuss semantics" enhancement sub-issue.
- `blocker-handling.md` — the blocker-flagging mechanism/label, re-queue mechanics, and the interaction with `push-issue-to-queue`/`finish_on_empty_queue`/the blocked-by dependency gate. Refined by the "blocker flagging & resume mechanics" enhancement sub-issue.

List both under `## Parts` in the hub. The hub itself stays an overview (goal, scope, status, fold map, links to the parts) with no duplicated design content.

Start the hub's `## Fold map` with these initial rows (later issues may refine them further):

| Part / section | Destination |
| --- | --- |
| hub: Goal, Scope | `drop` |
| `autonomous-flow.md` | `docs/agents/architecture/auto-fix-all-pipeline.md` (new doc, same convention as `issue-tags.md`/`config-keys.md`) |
| `blocker-handling.md` | `docs/agents/architecture/issue-tags.md` (the new blocker-flagging label joins the canonical tag reference) |

Set the hub `Status` to `Drafting`. Set the hub's `**Folded by:**` to "the sub-issue of #1014 that carries the fold type label" — never write a literal issue number there, since the fold issue's number is not known when this issue is drafted. Add the row for the hub to `docs/agents/specs.md`.

### Scope

This issue decides structure only: the part layout, the initial fold map, `Status: Drafting`, the `**Folded by:**` placeholder, and the `docs/agents/specs.md` row. It does not decide the actual design answers (left to the two enhancement sub-issues of #1014) and does not touch the issue-entity/state refactor (a separate, external epic that #1014 is blocked by).

### Acceptance criteria

- The hub exists at the pointer path, with exactly the two parts `autonomous-flow.md` and `blocker-handling.md`, both listed under `## Parts`.
- The hub has `Status: Drafting`, a `## Fold map` covering the hub sections and both parts as above, and a `**Folded by:**` line that names the fold sub-issue by its label.
- `docs/agents/specs.md` has the row for the hub.

### Dependencies

None — this is the first sub-issue of the split.

## Benefits

Gives the autonomous pipeline overhaul a reviewable, agreed design (hub + two parts) before any implementation starts, and gives the two enhancement sub-issues a concrete file each to refine.
