# Typed drafts and the shape check in split.md

In "1. Generate one local file per sub-issue":

- **Flow A and Flow B:**
  - Generate the sub-issues in dependency order: generation, enhancements, then implementation-split (Flow A) or the implementations (Flow B), then fold. The count order then matches the dependency order.
  - Write each body from the matching `../templates/<type>.tmpl.md`. Types are the `SpecTypeLabels` keys: `generation`, `enhancement`, `implementation_split`, `implementation`, `fold`.
  - After each `create_sub_issue_file.sh` call, run `../scripts/spec_flow_draft.sh "$REPO_PATH" <id> type <FILE> <type>`. This records the type and stamps the pointer.
  - On exit `2`, report the reason and fix the draft or its type before going on.
- **Flow C:** unchanged. No templates, no `type` calls.

Before "2. Summarize and confirm", run `../scripts/spec_flow_draft.sh "$REPO_PATH" <id> check`. It returns `STATUS=ok` for Flow C.

- On `STATUS=invalid` (exit `2`), show the `REASON=` line and go back to the dialogue or the drafts until the check passes.
- On exit `1`, **fail with** `Spec flow check`.

In the confirmation summary for Flow A and Flow B, show each sub-issue's type beside its title, and the hub path once.

The declined exit keeps the manifest along with the drafts, so a resume finds the recorded flow. Add that to the "files remain locally" sentence.

## Files to Change

- `arcanum-split-issue/steps/split.md` — template use, `type` calls, the `check` gate, and the types shown in the summary.
