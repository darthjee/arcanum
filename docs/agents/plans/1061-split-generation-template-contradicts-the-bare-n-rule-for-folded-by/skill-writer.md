# skill-writer Plan: Split generation template contradicts the bare #N rule for Folded by

Main plan: [plan.md](plan.md)

## Shared contracts

The template must contain exactly: `<!-- fold-issue -->the sub-issue of #%%PARENT%% labelled `Spec Fold`<!-- /fold-issue -->`. The link step (node) later replaces the text between the markers with `#N`.

## Implementation Steps

### Step 1 — Reword the generation template
In `arcanum-split-issue/templates/generation.tmpl.md`:

- "What to do": set the hub's `**Folded by:**` to the bare `#N` of the fold issue, followed by the marked span. Drop the "never write a literal issue number" instruction.
- "Acceptance criteria": the `**Folded by:**` line names the fold issue as a bare `#N`.
- Extend the template note so the markers are kept when the placeholders are filled. Only the leading template note is removed.

### Step 2 — Describe the stamp in the push step
In `arcanum-split-issue/steps/push.md`, where `spec_flow_link.sh` is described, say that for Flow A and Flow B it also writes the fold issue's number into the generation issue's body.

## Files to Change
- `arcanum-split-issue/templates/generation.tmpl.md` — ask for a bare `#N` and add the marked span.
- `arcanum-split-issue/steps/push.md` — mention the stamp.
