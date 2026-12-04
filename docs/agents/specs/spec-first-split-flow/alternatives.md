# Alternatives Considered

Hub: [specs.md](specs.md)

This part records, per key decision, the options that were weighed, the one chosen, and why each other option was rejected. It is design-time context only. The reasons come from the owning parts and from the design decisions of #938; no option is listed that was not weighed.

## Pointer

Owning part: [pointer.md](pointer.md).

**Shape.** Chosen: a single line on its own, starting with the literal key `**Spec hub:** `.

| Option | Why it was rejected |
| --- | --- |
| A dedicated section (a heading with the link under it) | A section can be reworded, split or reordered by a body rewrite, so there is no single line for the parser and the push guard to match and preserve. The one-line key gives both the same anchored match (`^\*\*Spec hub:\*\* `). |
| An HTML comment | It is invisible to a reader of the issue, and the pointer is the claim that justifies the whole spec-governed flow. A hidden claim is easier to lose in a rewrite and harder to notice and review. |

**Link target.** Chosen: a Markdown link whose text and target are the same repo-relative hub path.

| Option | Why it was rejected |
| --- | --- |
| A blob URL (host, owner, branch and path) | It ties the issue to one host, owner and branch, so it breaks across forks and hosts, and the resolver would have to parse those parts out of an issue body. |
| A bare path with no link | It leaves no link text to compare with a target, so the resolver cannot detect a half-edited pointer. Requiring text and target to match makes a mismatch `invalid`. The link is deliberately not clickable on GitHub. |

## Preservation

Owning part: [guard.md](guard.md).

**Mechanism.** Chosen: one native-only command shared by every body-push path and enforced by code.

| Option | Why it was rejected |
| --- | --- |
| Per-skill prompt instructions ("keep the pointer") | A rewrite that rebuilds the body drops the pointer silently, with zero errors. An instruction in a prompt cannot be tested and each of the five covered body-push paths could drift. One parser shared with the resolver cannot drift. |

**Policy.** Chosen: re-insert a dropped pointer, and refuse a changed one unless `--allow-pointer-change` is passed.

| Option | Why it was rejected |
| --- | --- |
| Always refuse (on a drop as well as a change) | A rewrite that merely loses the line would block a legitimate edit, although the original line can be restored losslessly. |
| Always re-insert (on a change as well as a drop) | A changed pointer is a different claim. Silently overwriting it would undo a deliberate fix, such as the dialogue's "fix the field" or a rename. |

## Ordering

Owning part: [ordering.md](ordering.md).

Chosen: GitHub native "blocked by" dependencies, respected at queue entry and checked again at pop time.

| Option | Why it was rejected |
| --- | --- |
| A `Depends on` line in the issue body | It is a second line the push guard would have to preserve, and nothing enforces it. Native dependencies add nothing to the body and show the order in GitHub's UI. |
| A spec-readiness gate only | The resolver's `not_ready` verdict would then fail the flow one round per implementation issue. Ordering is what keeps that from happening. The gate stays as a second line of defence. |
| Refusing at push | The push order is the user's. A refusal there cannot see a blocker added later, and it would block pushing a whole split in one command. The check at queue entry accepts a blocker queued ahead or earlier in the same push. |
| Auto-reordering the queue | It hides the problem and breaks the order the user chose. A dependent listed before its blocker is refused, and the blocker is pushed. |
| Waiting at pop | An abandoned or reopened blocker would stall the loop indefinitely. At pop time the item fails explicitly with `blocked by #<b>`, leaves the queue, and is neither requeued nor retried. |

## Fold

Owning part: [fold.md](fold.md).

**Map ownership.** Chosen: the hub declares the `## Fold map`, started by the generation issue and refined by the enhancement issues. The fold only carries it out.

| Option | Why it was rejected |
| --- | --- |
| Decided at fold time | The fold would guess destinations and could not be reviewed first. A fixed, reviewed map makes the fold idempotent and re-runnable, and lets `spec_fold_check` refuse an unmapped part. |
| The hub suggests and the fold confirms | It splits the decision across two places and leaves the confirmation to an unreviewed run, with the same guessing risk. |

**Provenance form.** Chosen: a visible footer at the end of each destination section that received content.

| Option | Why it was rejected |
| --- | --- |
| An HTML comment | It is invisible to readers, so the resolver and a human would find the origin less easily. A visible footer can also be grepped under `docs/agents` for the exact hub path. |
| A central fold log | It sits far from the content it describes and is one more shared file to keep consistent. A footer at the destination stays with its content. |

Mutating the closed issues instead of writing provenance at the destination was also rejected: it would break the immutability of the pointer (see [fold.md](fold.md#the-fold-issue)).

## Migration

Owning part: [migration.md](migration.md).

Chosen: amend the pending `next/` migrations in place, plus one idempotent instructions migration for repositories that already have `docs/agents/specs.md`. The Specs bullet missed the 2.5.0 bump, so it is followed up instead (see [migration.md](migration.md#timing-constraint)).

| Option | Why it was rejected |
| --- | --- |
| A new standalone migration for the flow | There is nothing to migrate for the flow itself. The question and its branching live in the versioned skill, and the config keys' defaults live in the config registry. The then-unreleased `next/` migrations could still be edited, so a second migration would have been redundant. |

## Resolver, dialogue and reentrancy

Only the rejected options that the existing parts already state.

- **Resolver** ([resolver.md](resolver.md)): for `reason: missing`, the resolver consults git instead of guessing why the file is absent, because a guess would turn an unknown cause into a confident but false message.
- **Dialogue** ([dialogue.md](dialogue.md)): on a scope divergence, the consumer asks the user instead of choosing, because the spec governs technical design and the issue keeps scope and intent.
- **Reentrancy** ([reentrancy.md](reentrancy.md)): the parent's `Implementation breakdown` is a hint, not the source of truth. The spec wins where they disagree, and the split says what it changed or dropped.

## Linked, not repeated

The flow-choice and interaction alternatives already live in [interaction.md](interaction.md): the flow choice persistence, the split's flow question, and the resolver dialogue scripts.
