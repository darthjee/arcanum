# The parse function
Create `SpecHubPointer` with a static `parse(body)` that implements the "Rules" of the issue's Design section and returns this shape:

```text
{
  match: null | { index, sourceLine, normalized, text, target, hub, valid, reason, canonical },
  extra: [ { index, sourceLine } ],
  canonicalIndex
}
```

- **Lines.** Split the body on `\n`. Strip a trailing `\r` to get each line's `sourceLine`, and keep any other trailing whitespace. `normalized` is `sourceLine.trimEnd()`.
- **Fences (CommonMark).** A line indented by at most three spaces that holds three or more `` ` `` or `~` opens a fence. Backtick fences may not have a backtick in the info string. A fence closes on a line with the same character, at least as many of them, at most three spaces of indentation and nothing else but whitespace. An unclosed fence runs to the end of the body. Lines inside a fence, including the fence lines themselves, never match.
- **Match.** Use `/^\*\*Spec hub:\*\* /` on `sourceLine`. The first match is `match`, valid or not. Every later match goes to `extra`.
- **Value.** The value is the part of `normalized` after the key. Apply the link regex `^\[([^\]]+)\]\(([^)\s]+)\)$` and pick `reason` in this order:
  - a link followed by more text: `trailing_text`;
  - no link at all, or one with a title or `<…>`: `malformed_link`;
  - text different from the target: `text_target_mismatch`;
  - a path outside `docs/agents/specs/`, or one that is absolute or contains `..`, `./`, `//` or a trailing `/`: `outside_allowlist`;
  - any other path that matches neither `^docs/agents/specs/<topic>\.md$` nor `^docs/agents/specs/<topic>/specs\.md$`, with `<topic>` = `[a-z0-9]+(-[a-z0-9]+)*`: `not_hub_shape`.

  When the value is valid, `hub` is the text and `reason` is `null`. Otherwise `hub` is `null`, and `text`/`target` are `null` when no link parsed.
- **Canonical spot.** Fences don't matter for finding it. Find the first non-blank line. If it starts with `# ` (an ATX H1), the canonical spot is the next non-blank line after it; otherwise it is that first line. When there is no such line, `canonicalIndex` is `null`. `match.canonical` is `match.index === canonicalIndex`.
- **Not a string.** A non-string `body`, such as `undefined` or `null`, is treated as `''`.

Specs (`core/spec/lib/utils/spec-hub/SpecHubPointer_spec.js`, with `describe` blocks per `pointer.md` rule: Format, Value rules, Validation, Placement and Parser/fences) cover:
- both hub shapes as valid;
- each `reason`;
- the canonical spot with and without an H1, the H1 followed by blank lines, and an empty or whitespace-only body;
- a pointer off the canonical spot (`canonical: false`) and a second pointer (`extra`);
- a first pointer that is invalid followed by a valid one (the first still wins);
- `` ``` `` and `~~~` fences, a longer closing fence, a mismatched closing character, an unclosed fence and an indented fence;
- an indented pointer and a `> ` quoted pointer (no match);
- a near-miss key (no match);
- CRLF and trailing whitespace (still valid; `sourceLine` keeps the trailing whitespace);
- `..`, `./`, `//`, a trailing `/`, an absolute path, a part path such as `<topic>/flows.md`, a nested topic and an uppercase topic.

## Files to Change
- `core/lib/utils/spec-hub/SpecHubPointer.js` (new): the class with `parse`, plus private helpers for fence tracking, value classification and canonical-index lookup.
- `core/spec/lib/utils/spec-hub/SpecHubPointer_spec.js` (new): the specs for `parse`.
