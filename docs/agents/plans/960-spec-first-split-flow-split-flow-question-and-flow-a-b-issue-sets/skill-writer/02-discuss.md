# Wire the flow question and hub path into discuss.md

Add a new section between "1. Read the project's usual splitting concerns" and "2. Discuss". Renumber the sections that follow, including "3. Publish the parent draft to GitHub", which now pushes through `arcanum/_lib/issue_body_push.sh` (#964). Leave that push and its pointer-guard wording as they are.

1. **Resume check.** Run `../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --recorded`. If `FLOW=` is non-empty, use that flow (and `HUB=`, if set) and skip the prompt. This matches `interaction.md` ("When it runs").
2. **Checklist guidance.** Show any flow guidance from `docs/agents/arcanum-split-issue.md` in chat **before** the prompt.
3. **Prompt.** Run `../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id>` and handle each exit:
   - **`0`:** take `FLOW=`. If `SOURCE` is not `prompt`, print one line naming the applied flow and its source, for example "Spec flow: `none` (from repo config)".
   - **`3` (Chat):** the flow becomes a topic of the dialogue. Once it is agreed, run `--set <flow>`.
   - **`4` (`FALLBACK=chat`):** ask once with `AskUserQuestion`, built **only** from the `OPTION=` lines, in order. They are choice ids, as in `discuss-issue/steps/spec_dialogue.md`: map each one-to-one to its label from the menu-label table in [plan.md](../plan.md#shared-contracts) and mark the `DEFAULT=` option. Do not add, drop or reorder options.
     - A flow answer: run `--set <flow>`.
     - Chat, or a free-text "Other": treat it as exit `3`.
     - A dismissed question: treat it as `130`.
     - `AskUserQuestion` unavailable: fall back to agreeing the flow in chat, then `--set`.
   - **`1`:** **fail with** `Spec flow question`, passing no `--sub-issue` (see push.md's Failed exits). There is no silent default.
   - **`130`:** declined. Release the working tree, print the `declined` report ("Split of issue #<id> declined at the spec-flow question."), and end. A dismissal never applies the default.
4. **Hub path (Flow A or Flow B only).** Right after the flow is decided, agree the hub path as a dialogue topic:
   - Propose the default from `../scripts/spec_flow_draft.sh "$REPO_PATH" <id> suggest-hub "<parent title>"`, and mention that the single-file shape `docs/agents/specs/<topic>.md` is also accepted.
   - Record the agreed path with `… hub <path>`. On exit `2`, show `ERROR=` and ask again, with no attempt cap.
   - Abandoning the split here ends it as declined.
5. **Shape guidance for the dialogue.** In Flow A the proposed set is generation, enhancement×N (N ≥ 0), implementation-split, fold. In Flow B it is generation, enhancement×N (N ≥ 0), implementation×N (N ≥ 1), fold. A Flow B set that ends up with zero implementation issues is refused in the dialogue, with a suggestion to switch to Flow A through `--set specs-first`. Changing the flow clears the recorded hub, so record it again.

Also in "2. Discuss":

- In Flow A and Flow B, drop the "propose a dedicated 'write the spec' sub-issue" paragraph, because the generation issue covers it. Keep it for Flow C.
- The parent draft's `## Split` section lists the sub-issues and their types, but never the flow and never a pointer.

## Files to Change

- `arcanum-split-issue/steps/discuss.md` — new flow-question and hub-path section, every exit code handled, and the Flow A/B shape guidance.
