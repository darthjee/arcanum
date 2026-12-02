# Issue: Spec-first split flow: canonical spec-hub pointer and shared parser

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [pointer.md](docs/agents/specs/spec-first-split-flow/pointer.md)

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

The canonical `**Spec hub:**` pointer: its format, value rules, validation (allowlist rooted at `docs/agents/specs/`), placement, and the single shared parser that the resolver (item 4) and the push guard (item 7) both use, so they can't drift.

Likely agents: node.

## Expected Behavior
- One shared parser implements the format, value rules, validation, placement and fenced-code-block rules of `pointer.md`, with specs for each rule.
- `SpecHubPointer.parse` returns the shape in "API". `format` and `insert` produce lines and bodies that `parse` reads back as a valid, canonical match.
- `pointer.md` ("Validation") states the kebab-case `<topic>` rule.
- The module does no I/O, and every parser-level row of `testing.md`'s Resolver table has a unit spec.

## Solution

### Scope
In scope:
- One shared module that parses and checks the pointer, exactly as `pointer.md` defines it. It covers the format, value rules, validation, placement and fenced-code-block rules.
- A one-line amendment to `pointer.md` ("Validation"): `<topic>` is kebab-case (`[a-z0-9]+(-[a-z0-9]+)*`), as `docs/agents/specs.md` already requires for topic names.
- Two small helpers in the same module, so the pointer is never placed in two different ways:
  - `format(hubPath)`: builds the canonical pointer line.
  - `insert(body, line)`: puts a line at the canonical spot.

  The split emitters (#960) and the push guard's re-insertion (#964) both use them.

#960 and #964 call these helpers rather than placing the pointer themselves.

Out of scope, owned by the consumer issues:
- Any file system or git access: hub and part existence, `lstat`/symlinks, deletion history.
- The resolver's states and `warnings[]` wording (#961).
- The guard's fetch, compare and `--allow-pointer-change` logic (#964).
- A dispatch command: see "Solution".

### Design
**A library module, not a command.** The module is `core/lib/utils/spec-hub/SpecHubPointer.js`. `utils/spec-hub/` is a new subfolder under `core/lib/utils/`, owned by `node`, where the resolver's hub-parsing helpers can live later. All of its consumers are native: the resolver, the guard, the `spec_fold_check` preflight and the split's push scripts in `core/lib/commands/arcanum-split-issue/`. So they import it directly, and no shell or dispatch entry point is added here. A consumer that later needs a CLI wraps it in its own issue.

**One function both extracts and classifies.** `parse(body)` always returns the first match, valid or not, together with whether it is valid:
- the guard only needs the raw line, because it protects even an `invalid` pointer verbatim;
- the resolver also reads the validity and the hub path.

This keeps a single parser, as the spec requires, with no separate validator that could drift.

#### API
```text
SpecHubPointer.parse(body) -> {
  match: null | {
    index,        // 0-based line index in the body
    sourceLine,   // the raw line without its terminator (\n or \r\n), trailing whitespace kept
    normalized,   // sourceLine with trailing whitespace removed (the guard compares this)
    text, target, // the link text and target, or null when the value is not a single link
    hub,          // equal to text when valid, otherwise null
    valid,        // boolean
    reason,       // null | 'malformed_link' | 'trailing_text' | 'text_target_mismatch'
                  //      | 'outside_allowlist' | 'not_hub_shape'
    canonical     // true when index is the canonical spot
  },
  extra: [ { index, sourceLine } ],  // later matches outside fences, in body order
  canonicalIndex                     // index of the canonical spot, or null for an empty body
}
SpecHubPointer.format(hubPath) -> '**Spec hub:** [hubPath](hubPath)'  // throws when hubPath is not a valid hub
SpecHubPointer.insert(body, line) -> body with line at the canonical spot
```
The parser returns facts, not messages. The resolver turns `canonical: false` and `extra[]` into `warnings[]` entries.

#### Rules
- **Matching.** A line matches when it starts with `**Spec hub:** `: case-sensitive, a single space, no indentation (`^\*\*Spec hub:\*\* `). Lines inside fenced code blocks never match.
  - The first match wins, even when it is invalid. Every later match goes to `extra[]`.
  - A near-miss key, such as `**Spec hub:**[...]` with no space or `**spec hub:**`, is not a match, so the body counts as having no pointer.
- **Value.** The value is the rest of the line after the key, with trailing whitespace and `\r` stripped. It must be exactly one `[text](target)`, matched with `^\[([^\]]+)\]\(([^)\s]+)\)$`. The `reason` is:
  - `trailing_text` when a link parses but text follows it;
  - `malformed_link` when there is no link at all, or the link has a title or `<…>` brackets;
  - `text_target_mismatch` when the text and the target differ.
- **Validation.** The text is checked against two exact shapes, with no normalisation:
  - `^docs/agents/specs/<topic>\.md$`
  - `^docs/agents/specs/<topic>/specs\.md$`

  `<topic>` is kebab-case, matching `[a-z0-9]+(-[a-z0-9]+)*` (the naming rule in `docs/agents/specs.md`). Checks are pure string checks:
  - absolute paths, `..`, `./`, `//`, a trailing `/` or anything outside `docs/agents/specs/` gives `outside_allowlist`;
  - any other path under `docs/agents/specs/` gives `not_hub_shape` (for example `<topic>/flows.md` or a nested topic).
- **Fences** follow CommonMark:
  - a fence opens with three or more backticks or tildes, indented by at most three spaces;
  - it closes with the same character, at least as many of them, and no info string;
  - an unclosed fence runs to the end of the body.
- **Canonical spot.** The body "opens with an H1" when its first non-blank line is an ATX H1 (`# `). A setext H1 does not count, because no emitter writes one.
  - With an H1, the canonical spot is the first non-blank line after it.
  - Otherwise, it is the first non-blank line of the body.
- **`insert`** follows the layout of the examples in `pointer.md`:
  - it places `line` followed by a blank line in front of the canonical spot's line;
  - after an H1 alone, it appends a blank line and then `line`;
  - in an empty or whitespace-only body, the result is `line` alone;
  - it keeps the body's line endings (`\r\n` when the body uses them);
  - it does not look for existing matches: whether to insert is the caller's decision.

### Edge cases
- CRLF line endings and trailing whitespace on the pointer line are not trailing text. `sourceLine` keeps them and `normalized` drops them.
- An unclosed fence hides every pointer after its opening line.
- A fence closed by the other character (a backtick fence followed by a `~~~` line) is not closed.
- Two pointers where the first is invalid: the first is still `match` (invalid), and the second goes to `extra[]`.
- An empty body: `match: null`, `canonicalIndex: null`.
- An indented pointer or one inside a `> ` quote: not a match (the `^` anchor).
- A pointer inside the H1 line, or a setext-underlined body: handled by the rules above, with no special case.

### Backward compatibility and migration
The module is new and nothing calls it yet, so existing behaviour does not change. A body with no pointer gives `match: null`, which consumers map to `none`, today's behaviour. No per-repo migration is needed, and there is no user interaction, so no master script.

### Performance and security
- The module does no I/O. Validation runs before any consumer reads a file, which is what stops an issue body from steering a file read.
- Every regex is anchored and linear, with no nested quantifiers, so a large or hostile body cannot cause catastrophic backtracking.
- Consumers must not read anything when `valid` is false. Documenting that is the resolver's job (#961).

### Testing strategy
`core/spec/lib/utils/spec-hub/SpecHubPointer_spec.js` has one `describe` per `pointer.md` rule: Format, Value rules, Validation, Placement and Parser (fences). Each edge case above gets its own example.

The parser-level rows of `testing.md`'s Resolver table are also covered here, as unit tests:
- text ≠ target;
- a second pointer line;
- a fenced pointer (``` and ~~~);
- a path that is not a hub shape or not canonical;
- trailing text.

The resolver and guard specs keep their own rows as integration tests.

`format` gets round-trip specs: its output parses as valid. `insert` gets specs for a body with an H1, a body without one, an empty body and a CRLF body, and its output always parses back as a canonical match.

## Dependencies
- **Blocked by:** none.
- **Blocks:** Spec-first split flow: pointer preservation in body rewrites (push guard); Spec-first split flow: shared spec resolver; Spec-first split flow: spec_fold_check preflight and verification; Spec-first split flow: split flow question and Flow A/B issue sets; #946 (fold).
- The "blocked by" links are created by #945 after the push.
