# The format and insert helpers
Add two static helpers to `SpecHubPointer`, so placement is written in one place, for the split emitters (#960) and the push guard's re-insertion (#964):

- **`format(hubPath)`** returns `**Spec hub:** [hubPath](hubPath)`. It throws an `Error` naming the path when `hubPath` fails the step-01 validation, using the same checks rather than a second copy of the regexes.
- **`insert(body, line)`** returns `body` with `line` at the canonical spot:
  - **H1 followed by content:** `line`, then a blank line, inserted in front of the first non-blank line after the H1.
  - **No H1:** the same, in front of the first non-blank line.
  - **H1 alone** (nothing after it but blank lines): the H1, a blank line, then `line`.
  - **Empty, whitespace-only or non-string body:** `line` alone.

  When the body contains `\r\n`, use `\r\n` for the inserted line endings. `insert` never inspects existing matches.

Specs, in the same spec file:
- `format` round-trips: `parse(format(p))` is valid and canonical, for both hub shapes.
- `format` throws on an invalid path.
- `insert` covers a body with an H1 and content, one without an H1, an H1 alone, an empty body and a CRLF body.
- `insert` keeps an existing fenced copy, as in the guard's "moved into a fence" case.
- For every `insert` case, `parse` on the result gives a `match` at `canonicalIndex` with the inserted `sourceLine`.

## Files to Change
- `core/lib/utils/spec-hub/SpecHubPointer.js`: add `format` and `insert`.
- `core/spec/lib/utils/spec-hub/SpecHubPointer_spec.js`: add the `format` and `insert` specs.
