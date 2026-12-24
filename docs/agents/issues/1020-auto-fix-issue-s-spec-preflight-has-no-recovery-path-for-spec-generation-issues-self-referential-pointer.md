# Issue: auto-fix-issue's spec preflight has no recovery path for Spec Generation issues (self-referential pointer)

## Description

`auto-fix-issue`'s spec preflight checks every issue's declared `**Spec hub:**` pointer before letting the fix step touch code. A `Spec Generation` issue's pointer names the very file its own job is to create, so at that moment the hub is guaranteed to be missing — yet the preflight treats a missing hub as `not_ready` and fails unconditionally, with no automated recovery. This makes a `Spec Generation` issue (the first step of the spec-first split's Flow A/B) structurally unable to clear `/auto-fix-issue`, and therefore `/auto-resolve-issue`/`/auto-fix-all`.

## Problem

A "Spec Generation" issue's body carries a `**Spec hub:**` pointer to the very file the issue's own job is to create (`spec-pipeline.md`, "Issue-to-spec pointer": *"The generation issue creates the file at that path; every other issue only reads it."*).

`auto-fix-issue`'s Step 2b spec preflight (`spec-preflight`) resolves that pointer on every run, including the generation issue's own fix step. Since the hub does not exist yet, the resolver reports `not_ready` (`missing`), and verdict row 1 of the preflight table fails unconditionally, regardless of the plan's content:

> `not_ready` → `fail` → `spec not ready: <REASON> at <path>; <MESSAGE>`

This makes a Spec Generation issue structurally unable to clear `auto-fix-issue`, and therefore `auto-resolve-issue`/`auto-fix-all`, even though:

- the plan for the issue explicitly documents this as expected (its `## Notes`: *"Planned without the declared spec ... by user choice in discuss-issue — expected here, since creating that very file is this issue's own deliverable."*);
- the only interactive escape hatch (the spec dialogue's "write it now" option) exists in `plan-issue`/`discuss-issue`, but not inside `auto-fix-issue`'s fully-autonomous preflight, so there's no automated recovery short of dropping out of the autonomous pipeline entirely.

### Reproduction

1. Split an Epic with Flow A (`/arcanum-split-issue`), producing a Spec Generation sub-issue.
2. Plan it (`/plan-issue` or `/auto-plan-issue`) — succeeds; the missing hub is correctly treated as expected.
3. Run `/auto-fix-issue <id>` (directly, or via `/auto-resolve-issue`/`/auto-fix-all`).
4. Step 2b's preflight fails with `spec not ready: missing at <hub path>; ...`, even though creating that hub is this issue's entire deliverable.

### Context

Hit this on darthjee/tent#407 ("Generate spec: first-run configuration flow for Tent"), part of the Flow A split of darthjee/tent#406. Worked around manually this time by writing the spec hub and parts by hand and pushing them to `issue-407` before re-running `/auto-resolve-issue`.

## Expected Behavior

A `Spec Generation`-labelled issue whose declared hub has never existed (`reason: missing`, git evidence `history: none`) should clear the preflight and let its fix step create the hub, exactly as an issue with no spec pointer at all would. Every other `not_ready` reason (`invalid`, `partial`), every other git-evidence state (`deleted`, `unknown`), and every non-`Spec Generation` issue keep today's fail-closed behavior unchanged.

## Solution

### Chosen approach

Exempt a `Spec Generation`-labelled issue (real GitHub label, see `docs/agents/architecture/issue-tags.md#spec-type-labels`) from verdict row 1 of `SpecPreflight`'s table — but only for the exact narrow case this issue is about, not every `not_ready` reason:

- `result.state === 'not_ready'`
- `result.reason === 'missing'` (the hub is absent; `invalid` and `partial` are never exempted — see Edge cases)
- the resolver's git evidence for the hub path has `history: 'none'` (the hub never existed, i.e. "spec generation has not run yet" — not `deleted` or `unknown`; see Edge cases)
- the issue being preflighted carries the `Spec Generation` label

When all four hold, the verdict becomes `ok` with an empty `HUB`/no `PART` lines — the same shape as today's `state: 'none'` case — so the fix step proceeds exactly as an issue with no spec pointer would, and creates the hub as its own deliverable. Once the hub exists (even only in the working tree — the resolver already treats working-tree existence as authoritative), the next preflight call sees `ready` and verdict rows 2–6 apply unchanged.

The documented alternative (keep fail-closed, just document the dead-end) was rejected: it doesn't actually fix the bug title ("no recovery path"), it only writes the gap down, defeating the purpose of `auto-resolve-issue`/`auto-fix-all`'s full automation for this issue type.

The alternative of handling this at the skill/orchestrator level (e.g. `auto-fix-issue` checking the label itself and skipping the `spec_preflight.sh` call entirely for generation issues) was also considered and rejected: it would bypass the drift check too, losing protection on any later resume of the same generation issue after the hub already exists. Keeping the exemption inside `SpecPreflight`'s single verdict function keeps one implementation and lets it naturally re-tighten once the hub is there.

### Scope

In scope: `core/lib/commands/shared/SpecPreflight.js`'s verdict logic (row 1) and its tests; the verdict table and prose in `docs/agents/architecture/spec-pipeline.md`'s "Fix-step preflight" section (new row, `Spec Generation` label documented as part of the pointer/resolver inputs it consults).

Out of scope: the interactive dialogues (`discuss-issue`, `plan-issue`, `spec_dialogue.sh`) — they already have their own escape hatch (`SPEC_PROCEED`/"proceed without the spec") and need no change. The PR-phase preflight in `auto-resolve-issue/steps/handle_comment.md` needs no separate code change either, since it already calls the same shared `SpecPreflight.inspect` — it inherits the fix for free, which is itself evidence the fix belongs in `SpecPreflight`, not in a calling skill.

### Edge cases

- **`partial` reason** (hub exists, some parts missing): never exempted, even on a `Spec Generation` issue. A partially-written multi-part hub is a real anomaly (an interrupted previous run, or manual tampering) that still deserves a human look, not silent continuation.
- **`invalid` reason**: never exempted. A malformed pointer is always a real problem regardless of label.
- **Hub `history: 'deleted'`** (the resolver's git evidence shows the hub existed and was removed, e.g. folded): never exempted even when `reason === 'missing'`. Re-creating it silently would fight the fold, which deliberately removes spec files once their content is folded into `docs/agents`. This is exactly the resolver's own distinction between `history: none` ("spec generation has not run yet") and `history: deleted` — only the former is the expected generation-issue state.
- **Hub `history: 'unknown'`** (not a work tree, shallow clone, git unavailable/failing, or an uncommitted deletion still present in `HEAD`): never exempted — the resolver itself never offers Restore here either, so it's treated the same as "can't tell," not "safe to proceed."
- **Mislabeled issue**: a non-generation issue someone manually tags `Spec Generation` would also clear the exemption. This is an accepted, pre-existing trust model, not a new risk: every other spec type label (`Spec Split`, `Spec Fold`, etc.) and the `Epic` label already gate real pipeline behavior purely by label presence, with no additional verification — see Security considerations.
- **Re-run after the hub is created but uncommitted**: covered above under "Chosen approach" — the resolver's working-tree-existence rule means the exemption naturally stops firing on the very next preflight call once the fix step has written the file, with no extra bookkeeping needed.

### Backward compatibility

No behavior changes for any issue without the `Spec Generation` label, or for a `Spec Generation` issue once its hub exists, or for any other `not_ready` reason. The PR-phase preflight picks up the fix automatically (see Scope) with no separate change, which is itself a backward-compatibility check: existing non-generation flows through `handle_comment.md` are untouched because the new condition only ever flips row 1 to `ok` under the four-part test above.

### Testing strategy

Unit tests in `SpecPreflight`'s existing spec file, covering:

- `Spec Generation` label + `reason: missing` + `history: none` → `PREFLIGHT=ok`, empty `HUB` (the fix).
- `Spec Generation` label + `reason: missing` + `history: deleted` → still `fail` (no resurrection of a folded spec).
- `Spec Generation` label + `reason: partial` → still `fail`.
- `Spec Generation` label + `reason: invalid` → still `fail`.
- No `Spec Generation` label + `reason: missing` → unchanged `fail` (regression guard for every non-generation issue).
- `Spec Generation` label, hub now `ready` (simulating a second run after the first created the file) → normal rows 2–6 apply unchanged.

### Security considerations

This narrows the preflight's documented fail-closed "Safety criterion" (a declared-but-missing spec is normally the unsafe case that stops automation for a human) for exactly one case: the issue whose own declared job is to create that file, with git evidence that it never existed before. The narrowing is as tight as the four-part test above, not a blanket "generation issues skip preflight." The residual risk — a manually mislabeled issue skipping the check — already exists for every other label-gated pipeline behavior in this codebase (`Epic`, the other four spec type labels), so this introduces no new attack surface or trust boundary.

### Migration needed?

No — no config shape change, no renamed/moved file.

### Script-driven interaction?

No — this is a pure library change inside `SpecPreflight.js`'s verdict function, not a skill that prompts the user.

### New root-level folder?

No.

## Benefits

- Closes the only structural gap in the spec-first split's full automation: a `Spec Generation` issue can now go all the way through `/auto-resolve-issue`/`/auto-fix-all` with no manual intervention, matching what the issue's own plan already documents as expected.
- The exemption is narrow (one label, one `not_ready` reason, one git-evidence state) and self-tightens the moment the hub exists, so it adds no new attack surface beyond the existing label-gated trust model already used for `Epic` and the other spec type labels.
- No change needed in any interactive skill, the PR-phase preflight, or any other call site — fixing the shared `SpecPreflight` verdict function fixes every consumer at once.
