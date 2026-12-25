# Section parsing and rendering

Pure string processing under `core/lib/utils/issue/`, following the issue's "Section format" and "Edge cases".

- Extract the fence scanning from `SpecHubPointer` into a shared helper, with no behavior change there.
- Locate every `## Blocking questions` section outside fences (ending at the next `#`/`##` heading or end of body) and merge them.
- Parse entries (`### Question <n>: <stage>`, optional `PR:`, quoted question, `Answer:`). Fail on anything that cannot be parsed, including an unclosed fence.
- Render the section, renumbering entries; retain answers for unchanged question text and keep answered entries absent from the new set.
- Move answered entries to `## Autonomous decisions` (create or append).
- Accept and preserve CRLF.

Relies on: [where the question is written](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written), [how re-queuing resumes](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes), [testing](../../../specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## Files to Change
- `core/lib/utils/issue/FenceScanner.js` — new shared fence helper.
- `core/lib/utils/spec-hub/SpecHubPointer.js` — use the helper.
- `core/lib/utils/issue/BlockingQuestions.js` — section parse, merge, render and resume transforms (split into more files if it grows).
- `core/spec/lib/utils/issue/` — specs for both.
