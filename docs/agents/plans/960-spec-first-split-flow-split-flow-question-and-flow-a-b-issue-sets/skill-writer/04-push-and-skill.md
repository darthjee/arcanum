# Post-push linking in push.md, and SKILL.md

In `push.md`:

- After every sub-issue has been created, and before `finish.sh`, run:
  - `../scripts/spec_flow_link.sh "$REPO_PATH" <id> <file>:<new_id>...`
  - Pass one pair per sub-issue created in this run: every `CREATED` pair plus any recovered through `create_sub_issue.sh`.
- This covers both paths that reach `finish.sh`: `STATUS=ok`, and "Recovery completes". Call it unconditionally. The script itself returns `STATUS=skipped` for Flow C and makes no GitHub call.
- **`STATUS=ok` or `skipped`:** continue to `finish.sh`.
- **`STATUS=failed` (exit `1`):** report `ERROR=`. The run may re-invoke the script, which is idempotent and adds only what is missing. If the user stops, **fail with** `Link sub-issues`, passing every created `--sub-issue`. The manifest is kept.
- Never edit any pushed body afterwards, so the push guard is never involved.
- Keep the `push_sub_issues.sh` and `create_sub_issue.sh` calls exactly as they are.

In `SKILL.md`:

- In the description and the Step 3 line, mention that the discussion opens with the spec-flow question (Flow A, B or C).
- Mention that Flow A and Flow B produce typed sub-issues that carry the spec-hub pointer.

## Files to Change

- `arcanum-split-issue/steps/push.md` — `spec_flow_link.sh` call on both success paths, and its failure handling.
- `arcanum-split-issue/SKILL.md` — mention the flow question and the Flow A/B issue sets.
