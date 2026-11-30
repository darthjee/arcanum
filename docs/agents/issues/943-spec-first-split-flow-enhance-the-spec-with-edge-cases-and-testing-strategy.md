# Issue: Spec-first split flow: enhance the spec with edge cases and testing strategy

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)

## Description

Parent epic: #938 (Spec-first split flow for `arcanum-split-issue`). This epic runs through the flow it introduces (Flow A). The full design decisions live in #938. This is a **spec enhancement** issue. It refines the spec hub created by the generation issue.

### Spec status

When this issue closes and no other spec enhancement issue (#941–#944) is still open, set the hub's `Status` to `Ready` and update the Status column of the spec's row in `docs/agents/specs.md`, in the same PR. Otherwise, leave it at `Drafting`.

### Dependencies

Blocked by: the spec generation issue. Blocks: the implementation-split issue.

## Problem

The spec hub leaves edge cases and the testing strategy open (its Open points name #943 and `testing.md`), and implementation cannot be split until they are settled. The spec must record:

- **Edge cases** across the resolver, the push guard, queue entry and pop, the fold, and the interaction scripts: for example a hub listing parts outside its directory, symlinks, a renamed topic, a second pointer line, a pointer in a code block, a fold re-run after a partial failure, a dependency fetch that fails, or a reopened blocker. Each case needs an expected behaviour.
- **Testing strategy:** for each piece, what is tested where (`core/spec/`, script tests, fixtures for git deletion history and GitHub dependencies), and which acceptance criteria of #938 each test covers.

## Expected Behavior

- A new spec part `testing.md` holds an edge-case table per area with the expected behaviour for each case, the acceptance mapping, the test locations and fixtures, and the manual acceptance checks.
- Every acceptance criterion in `acceptance.md` (the criteria of #938) is mapped to at least one planned test.
- Every edge-case decision that changes behaviour is written normatively into its owning part (`pointer.md`, `resolver.md`, `dialogue.md`, `interaction.md`, `guard.md`, `ordering.md`, `fold.md`, `reentrancy.md`).
- The hub's Key decisions, Scope, Open points, Parts and `## Fold map` are updated (see [Spec deliverable](#spec-deliverable)).

## Solution

The following decisions were reached while enhancing this issue. The PR that closes it writes them into the spec as described in [Spec deliverable](#spec-deliverable).

### Edge cases: resolver

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | A part link escapes the spec root (`..`, an absolute path, another topic) | `not_ready` / `invalid`; nothing is read (already in `resolver.md`). |
| 2 | Pointer link text differs from its target | `invalid` (already in `pointer.md`). |
| 3 | A second pointer line, even with a different path | The first match wins; a `warnings[]` entry is added (already in `pointer.md`). |
| 4 | A pointer inside a fenced code block (```` ``` ```` or `~~~`) | Ignored by the shared parser, so the resolver and the push guard both skip it. Example pointers in issue bodies (for example `docs/agents/specs/<topic>/specs.md` inside a fence) must not make an issue `invalid`. Indented code and `> ` quotes already fail the `^` anchor. |
| 5 | A symlink: the hub, a part, or the topic directory | `invalid`. The resolver `lstat`s every path it would read and rejects any symlink, with no realpath-containment exception. |
| 6 | A renamed topic (`git mv` of the hub or directory) | `missing`. The git evidence detects the rename (`git log -M --diff-filter=R`) and reports `renamed_to: <new hub path>` instead of a plain deletion. The dialogue offers **"Update the pointer to `<new>`"**, pushed through the guard with `--allow-pointer-change`, like Fix. |
| 7 | Links in the hub outside `## Parts` | Ignored. Only links under `## Parts` are parts. A single-file hub has no `## Parts`, so `parts[]` is empty. |
| 8 | A part that is a directory or not `.md`; a part listed twice | Directory or non-`.md`: `invalid`. Listed twice: deduplicated silently. |
| 9 | A pointer path that is not a hub shape (for example `…/<topic>/flows.md`) or not canonical (`./`, `//`, a trailing `/`) | `invalid`, with no normalisation. |
| 10 | Trailing text after the link on the pointer line | `invalid`. |
| 11 | A shallow clone, or git unavailable | `missing` with `history: unknown`, never "generation has not run yet". Restore is not offered. |
| 12 | The spec exists only in the working tree (uncommitted) | `ready`. Existence is checked on the working tree; git is used only for evidence. |

**Spec impact beyond `testing.md`:**

- `pointer.md` (Parser): fenced code blocks are skipped.
- `resolver.md`: symlink rejection, `## Parts`-only discovery, the `history: unknown` evidence, and the `renamed_to` evidence.
- `dialogue.md` and `interaction.md` (the resolver dialogue): the new "Update the pointer to `<new>`" option for a rename. Add `CHOICE=repoint` with `PATH=<new>` to the `spec_dialogue.sh` output contract, and make it the second caller allowed to pass `--allow-pointer-change`.

### Edge cases: push guard

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | The current body has no pointer; the new body adds one | Pass, with a warning. Adding a pointer is a new claim, never a loss, and the split's "add the pointer" path relies on it. |
| 2 | Dropped pointer, with a new body that opens with an H1, has no H1, or is empty | Re-insert at the canonical spot from `pointer.md`. An empty new body becomes the pointer line alone. |
| 3 | The pointer is kept verbatim but moved to another line | Pass, without relocating it. The resolver honours it and warns that it is off the canonical spot. |
| 4 | Cosmetic reformatting (trailing whitespace, CRLF line endings) | Normalised before the compare, so it passes. Any other difference (the key, the link text, the target, extra text) is a **change**, refused without `--allow-pointer-change`. |
| 5 | The new body moves the pointer into a fenced code block | Treated as dropped, because the parser skips fenced pointers. The original line is re-inserted at the canonical spot, and the fenced copy stays. |
| 6 | The current pointer is itself `invalid` (for example, text ≠ target) | Protected verbatim. The guard protects the claim, not its validity; fixing it is the dialogue's job. |
| 7 | The current body has two pointer lines | Only the first match is protected; later ones may be dropped. A new body that keeps the first and adds another passes (the resolver warns). |
| 8 | Fetching the current body fails | **Fail closed:** refuse the push with a non-zero exit. This deliberately differs from the dependency-fetch rule in `ordering.md` (fail open), because a silent pointer drop is the exact risk the guard exists to prevent. |
| 9 | `--allow-pointer-change` with a new body that drops the pointer entirely | The override permits a change, never a removal: the pointer is re-inserted. Removing a pointer is not supported by the pipeline; it takes a manual edit on GitHub. |
| 10 | The body is edited on GitHub between the guard's fetch and the push | Accepted race, out of scope. |
| 11 | A closed issue | Same behaviour; the guard is indifferent to issue state. |

**Spec impact beyond `testing.md`:** `guard.md` (Outcomes) gains the addition-with-warning rule, cosmetic normalisation, fail-closed on fetch failure, and the no-removal rule for the override. Its callers list now names both "fix the field" and "update the pointer" (rename) as the dialogue options that pass `--allow-pointer-change`.

### Edge cases: queue entry and pop

`queue.sh pop` removes the head only once the issue is done, so the issue `auto-fix-all` is working on stays at the head of the queue file. An in-progress blocker therefore counts as "queued ahead". Refusals are per id, like Epics; the remaining ids are pushed in one call.

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | Fetching dependencies fails at queue entry | Accept the id with a warning (`could not fetch blockers of #<id>; pop time will check`), as `ordering.md` already says. |
| 2 | Fetching dependencies fails at pop | **Fail closed:** the item fails explicitly (`could not verify blockers of #<id>`) and leaves the queue, with no requeue and no retry. Pop is the last check. |
| 3 | A blocker closed as not planned or as a duplicate | Still blocking: only a `completed` closure satisfies a blocker. At entry the id is refused (`#<id> is blocked by #<b>, closed as not planned`); at pop the item fails. This is stricter than GitHub's UI on purpose: an abandoned spec issue must not let implementation through. |
| 4 | A blocker reopened after the dependent was queued | Caught at pop: `blocked by #<b>`; the item leaves the queue (already in `ordering.md`). |
| 5 | A blocker fails at pop while its dependents are still queued | No cascade removal. Each dependent fails at its own pop with `blocked by #<b>`; the check runs before any work, so it is cheap. |
| 6 | A cross-repo blocker (`owner/repo#n`) | It cannot be queued here: while it is open, the id is refused at entry (`#<id> is blocked by owner/repo#n, which is outside this queue`). Pop treats it like any open blocker. |
| 7 | A dependency cycle | Refused naturally at entry, because neither issue can be ahead of the other. No dedicated cycle detection; the message names the blocker. |
| 8 | One push in the wrong order (a dependent listed before its blocker) | The dependent is refused and the blocker is pushed. The push order is never reordered automatically. |
| 9 | The id is already queued | Same as today; no new rule. |
| 10 | A blocker added after queue entry | Caught at pop. |
| 11 | `auto-resolve-issue` started directly with an open blocker | Fails on start with `blocked by #<b>` (already in `ordering.md`). |
| 12 | A blocker queued behind the dependent | The dependent is refused at entry; if it was queued first, it fails at its pop. |

**Spec impact beyond `testing.md`:** `ordering.md` gains the pop-time fail-closed rule on fetch failure, the `completed`-only satisfaction rule (at both entry and pop), the cross-repo refusal message, and the explicit no-cascade rule.

### Edge cases: fold

The fold is a normal fold-type issue carried out by an implementation agent in a single PR. "Partial failure" means an interrupted run on the issue branch; merging the PR is atomic.

**Enforcement: a native preflight command, `spec_fold_check`** (native-only, like the resolver, with its own `core/spec` tree). It runs every refusal check below and prints either a pass or one line per failure. The fold issue's plan runs it before editing anything. The checks are enforced by code, not by prompt instructions, matching the stance in `guard.md`.

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | A re-run after an interrupted fold (some footers written, some spec files already deleted on the branch) | Ordered steps: write the destinations and footers first; remove the spec files and the `specs.md` index row last. A re-run reads the spec from the base branch (`git show origin/main:<path>`) when the working tree no longer has it. Footers and folded content are never duplicated. |
| 2 | An open issue still carries the same pointer | `spec_fold_check` refuses and lists those issues. It searches the repository's open issues for the exact pointer line, excluding the fold issue itself and `Epic`-labelled issues. **This closes the "known gap" in `reentrancy.md`** (a missing implementation → fold link). |
| 3 | An incomplete map: a part under `## Parts`, or a hub section, with no `## Fold map` row | Refuse and list the unmapped entries. The map is fixed in a reviewed change; the fold never guesses a destination. |
| 4 | Files in the topic directory that are not listed under `## Parts` | Refuse and list them; removing the directory would silently lose content. |
| 5 | A map destination that does not exist yet | Create it (`fold.md` allows a new document named in the map). |
| 6 | A map destination outside `docs/agents/`, or containing `..` | Refuse. |
| 7 | A reused topic path: a destination already carries a footer for the same hub path from an older fold | Idempotency is keyed on (hub path, fold issue). A footer with a different `#N` does not count, so a new footer is added. The resolver's footer grep reports every match. |
| 8 | The hub's `Status` is not `Ready` | Refuse. |
| 9 | `**Folded by:**` is missing or names a different issue | Refuse; only the named fold issue may fold. |
| 10 | The `specs.md` index row is already gone | No-op. |
| 11 | A single-file hub (`docs/agents/specs/<topic>.md`) | Remove the file only. |
| 12 | A pointer-carrying issue opened after the fold merged | The resolver returns `missing` with the deletion commit and "content folded into `{destination}`" (already in `resolver.md`). |

**Spec impact beyond `testing.md`:**

- `fold.md` gains the step order, the base-branch read on re-run, the (hub path, fold issue) idempotency key, and the `spec_fold_check` preflight with its checks.
- `reentrancy.md`'s "Known gap" is closed by check 2 and should say so.

### Edge cases: interaction

`interaction.md` (from #942) already covers dismissal, invalid config values, no TTY with `ask_spec_flow=false`, resume after a config change, a failed Fix push, and a state still `not_ready` after an action. These are the remaining cases:

| # | Case | Expected behaviour |
| --- | --- | --- |
| 1 | The TTY closes mid-prompt, or Ctrl-C (SIGINT) | Treated as a dismissal: `CHOICE=abort` for the resolver dialogue, declined for the flow question. On SIGINT the script exits `130`, and the skills treat `130` as a dismissal, not a failure. |
| 2 | Restore when some target paths already exist (`partial`, possibly with local edits to the hub) | Restore writes only absent paths and never overwrites an existing file. |
| 3 | Restore in `partial` when the missing parts were deleted in different commits | The evidence is per missing part. The option offered is "Restore from `{latest deletion commit}`". After the re-run, any part still missing produces a new prompt. |
| 4 | A free-text "Other" answer in the resolver dialogue's `AskUserQuestion` fallback | Treated as Chat, as for the flow question. The exception is the Fix flow, where the free text is the `--fix-path` value. |
| 5 | Terminal escape injection: issue-derived strings (`source_line`, paths) printed on `/dev/tty` | **Strip control characters** (C0/C1 controls, including ESC) from every issue-derived string before it is shown on the TTY or emitted as message or `OPTION=` lines. This is added to the script's Security section. |
| 6 | A `--fix-path` rejected repeatedly (exit `2` in a loop) | No attempt cap: a human is answering, and Abort is always available. |
| 7 | Resume conflict: the split's draft records Flow A/B, but the issue has since gained a pointer | `reentrancy.md` wins. The split prints one line saying the recorded flow is overridden and why, and updates the draft. |
| 8 | Repoint (rename) to a path that is itself `not_ready` | The resolver re-runs after the push; the new state prompts again, as after Fix. |

**Spec impact beyond `testing.md`:** `interaction.md` gains rows 1–8 in the relevant Edge cases sections, and the control-character sanitiser in "Security and performance".

### Testing strategy: acceptance mapping

The tests reuse the existing helpers in `core/spec/support`: `dummies/FakeTty.js`, `utils/fakeGhBin.js` (records `gh` calls), `utils/gitFixtureRepo.js` and `utils/isolatedGlobalConfig.js`.

| # | Acceptance criterion (`acceptance.md`) | Planned test(s) |
| --- | --- | --- |
| 1 | Flow C output unchanged | Golden test on the split's push scripts. A Flow C draft runs with `fakeGhBin`; the recorded `gh` calls and bodies are compared with a fixture captured **before** the change. It also asserts no pointer line and no `dependencies/blocked_by` calls. |
| 2 | Flow A: four ordered types with the same pointer | Push-script test with a Flow A draft and `fakeGhBin`. It asserts the type labels, the identical pointer at the canonical spot in every body, and exactly the edges from `ordering.md` (REST calls recorded). |
| 3 | A valid pointer leads `plan-issue` to read the hub first | `spec_dialogue --context plan` spec: on `ready` it prints `STATE=ready`, `HUB=`, and the `PART=` lines in `## Parts` order. "Before planning" is skill prose, so it is a **manual acceptance check**. |
| 4 | Absent file, no deletion history: "generation has not run", automation blocked | Resolver spec with `gitFixtureRepo` (path never added): `missing`, history `none`. A spec on the non-interactive resolver CLI that `auto-plan-issue` uses: non-zero exit with reason and path. A shallow-clone fixture checks `history: unknown`. |
| 5 | A deleted file yields the deletion commit and the restore option | Resolver spec with add-then-delete commits: the commit is reported. `spec_dialogue` spec with `FakeTty`: Restore is offered; choosing it writes only absent paths and re-resolves. |
| 6 | A pointer drop is re-inserted, a change is refused, never silently | Guard spec with `fakeGhBin` serving the current body: the three regression tests from `guard.md` plus every row of [Edge cases: push guard](#edge-cases-push-guard). |
| 7 | A completed fold: no spec files, updated index, provenance, closed issues untouched | `spec_fold_check` spec for every refusal row. **New post-fold mode `spec_fold_check --verify <hub path> <fold issue>`:** no spec files, no index row, at least one footer with that exact (path, `#N`); it runs against the fold PR. `fakeGhBin` asserts no `issue edit` calls. The present-tense rewrite is a **manual acceptance check**. |
| 8 | An unmigrated repository still receives the question | `spec_flow_prompt` spec with no repo config and no checklist Specs bullet: it prompts on `FakeTty` with `none` pre-selected. `KeyRegistryDefaults_spec` checks that the registry defaults equal the code fallbacks. |
| 9 | `ask_spec_flow: false` skips the question and names the flow and its source | `spec_flow_prompt` spec across tiers (`isolatedGlobalConfig`): `FLOW=` and `SOURCE=local\|repo\|global\|default`, and `FakeTty` is never read. |
| 10 | No TTY: a single `AskUserQuestion` with the same options | A shared example for both scripts: the `OPTION=` lines on exit `4` equal the options the `FakeTty` run rendered, for every resolver `reason` and the split context. |
| 11 | `auto-plan-issue` never prompts; it fails on `not_ready` | Spec on the resolver CLI path `auto-plan-issue` uses: `/dev/tty` is never opened (asserted with `FakeTty`), and every `not_ready` reason exits non-zero. |

**Beyond the criteria:** the queue entry and pop rows are tested in the `autoFixAllQueue*` and `push-issue-to-queue` specs, with `fakeGhBin` serving dependencies.

**Manual acceptance checks:** behaviour that lives only in skill prose (rows 3 and 7) is listed in `testing.md` as explicit manual checks, with steps.

**Spec impact beyond `testing.md`:** `fold.md` gains the `spec_fold_check --verify` mode.

### Spec deliverable

**The rules go into their owning parts.** Every edge-case decision above that changes behaviour is written normatively into the part that owns it (see each topic's "Spec impact"):

- `pointer.md`: the fenced-block skip.
- `resolver.md`: symlinks, `## Parts`-only discovery, `history: unknown`, `renamed_to`.
- `dialogue.md` and `interaction.md`: the Repoint option and `CHOICE=repoint`, the interaction rows, and the control-character sanitiser.
- `guard.md`: pointer addition, cosmetic normalisation, fail-closed fetch, no removal under the override, and two override callers (Fix and Repoint).
- `ordering.md`: fail-closed pop, `completed`-only satisfaction, the cross-repo refusal, no cascade.
- `fold.md`: the step order, the base-branch read, the (hub path, fold issue) idempotency key, `spec_fold_check` and `--verify`.
- `reentrancy.md`: the "Known gap" is closed by `spec_fold_check`.

**New part: `docs/agents/specs/spec-first-split-flow/testing.md`.** It has four sections:

1. **Edge cases:** one table per area (resolver, push guard, queue entry and pop, fold, interaction), with the columns **Case | Expected behaviour | Rule in | Test**. "Rule in" links the owning part's section; the part stays the source of truth.
2. **Acceptance mapping:** the table from [Testing strategy: acceptance mapping](#testing-strategy-acceptance-mapping).
3. **Test locations:** for each new command (resolver, push guard, `spec_dialogue`, `spec_flow_prompt`, `spec_fold_check`), its `core/spec/lib/...` spec, its `core/spec/bin/...EngineDispatch_spec.js` shim spec, and the new fixtures. The fixtures are git histories (never added, deleted, renamed, shallow clone) built with `gitFixtureRepo`, plus `fakeGhBin` issue bodies and dependency responses.
4. **Manual acceptance checks:** the prose-only checks, with steps.

**Hub (`specs.md`):**

- **Key decisions:** add "Edge cases and testing strategy: [testing.md](testing.md)".
- **Scope (In):** add "the fold preflight and post-fold verification (`spec_fold_check`)".
- **Open points:** remove the #943 line; the label-names point stays.
- **Parts:** add `testing.md`.
- **Fold map:** add a `testing.md` → `drop` row (build history; the rules it restates are folded through their owning parts).

**Spec status:** as in [Spec status](#spec-status), the hub flips to `Ready` only if #944 is closed when this issue's PR merges. That check happens at implementation time.
