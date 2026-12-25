**Spec hub:** [docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)

## Context

A genuine blocker is written back onto the issue body by a deterministic script.

This issue implements part of the spec for #1018. The spec hub is the path in this issue's `**Spec hub:**` pointer. The hub is the technical source of truth: where it and this issue disagree on technical detail, the hub wins.

**Implements:** [blocker-handling.md#where-the-question-is-written](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#where-the-question-is-written), [blocker-handling.md#how-re-queuing-resumes](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#how-re-queuing-resumes), [blocker-handling.md#testing](docs/agents/specs/auto-fix-all-autonomous-pipeline/blocker-handling.md#testing)

## What to do

- Add a script that inserts or replaces the `## Blocking questions` section (stage or cause, question, PR number when there is one, `Answer:` line), never duplicating it and preserving the `**Spec hub:**` pointer.
- On resume, read the live issue body (a stale local file must not win), move answered questions to `## Autonomous decisions`, remove the section, and report the questions still unanswered so they are flagged again.
- If the write fails, print the questions in the output so the id can still be skipped.

- Carry the `**Implements:**` links above to the hub sections this issue implements.

## Acceptance criteria

- Running the writer twice yields a single section.
- The pointer survives every write.
- `core/spec` covers the section writer.

## Dependencies

None.

## Design

- Native-only command (same pattern as `issue-body-push`): a shim `arcanum/_lib/blocking_questions.sh`, a command under `core/lib/commands/shared/`, pure section parsing/rendering under `core/lib/utils/issue/`, and a `"native"` entry in `migration-status.json`.
- Three operations, all working on the live issue body (no local issue file is ever read):
  - `write <repo_path> <id> <questions_json_file>`: inserts or replaces the section.
  - `read <repo_path> <id>`: lists the entries and whether each is answered, without writing.
  - `resume <repo_path> <id> [--answers <json_file>]`: moves answered questions to `## Autonomous decisions`, removes the section and prints the unanswered ones.
- One shim takes the operation as its first argument (`blocking_questions.sh <operation> ...`) and dispatches one entrypoint per operation (`blocking-questions-write`, `-read`, `-resume`).
- `--answers` carries answers the caller found in owner or collaborator comments. The script does not interpret comments itself.
- An answer is any non-blank text from the `Answer:` line (same line included) to the next entry or section.
- Every push goes through the existing guarded body push, never with `--allow-pointer-change`. The body is fetched once: the same fetched body is transformed, guarded and pushed (extend `GuardedIssueBodyPush` with a transform entry point). The title is not changed.

## Section format

```markdown
## Blocking questions

Write each answer after its `Answer:` line, then re-queue the issue.

### Question 1: <stage or cause>

PR: #<number>

> <question, every line quoted>

Answer:
```

- The `PR:` line is omitted when there is no PR.
- Quoting every question line keeps question text from opening a section, a fence, an `Answer:` line or a pointer line.
- On resume, each answered entry is appended to `## Autonomous decisions` as `### Answered: <stage or cause>`, followed by the PR line (if any), the quoted question and the answer verbatim.

## Input and output

- `<questions_json_file>`: a non-empty array of `{ "stage": string, "question": string, "pr": number (optional) }`. `stage` is a single line.
- `--answers <json_file>`: an array of `{ "number": number, "answer": string }`, where `number` is the entry number printed by `read`.
- Entries are printed as one `ENTRY=<json>` line each (`number`, `stage`, `pr`, `question`, `answer`, `answered`).
- `write` prints `QUESTIONS=<count>`, then the push's `POINTER=` and `WARNING=` lines.
- `read` prints `QUESTIONS=<count>` and every entry.
- `resume` prints `MOVED=<count>`, `UNANSWERED=<count>`, the unanswered entries, then `POINTER=` and `WARNING=` lines when it pushed.
- Exit `0` on success. Exit `1` on a usage error, invalid input, a fetch or push failure, or an unreadable section, with the reason on stderr and nothing pushed.

## Edge cases

- Rewriting the section keeps an existing answer when the question text is unchanged (compared after trimming and line-ending normalization).
- An answered entry that is not in the new questions file stays in the section, so no user input is lost. Entries are renumbered on every write.
- A comment answer only fills an entry whose `Answer:` is blank: the section wins. An unknown entry number in `--answers` is invalid input.
- `## ` headings inside code fences are not section boundaries. The section ends at the next `#` or `##` heading outside a fence, or at the end of the body. The fence scanning is shared with `SpecHubPointer`, with no behavior change there.
- Several `## Blocking questions` sections (hand edits) are merged into one.
- Content in the section that cannot be parsed (stray text, a removed `Answer:` line, an unclosed fence) is never dropped: the operation fails and pushes nothing.
- CRLF line endings, as produced by web edits, are accepted and preserved.
- Resume with no section is a successful no-op with no push.
- A missing `## Autonomous decisions` section is created; an existing one is appended to.
- If the fetch or push fails on `write`, the input questions are printed to stdout as `ENTRY=` lines and the script exits non-zero. If the push fails on `resume`, all parsed entries are printed. A fetch failure on `read` or `resume` has no entries to print.

## Out of scope

- Adding or removing the `Needs Input` label, queue handling and `monitor-issues` behavior.
- Reading comments, and discarding the branch of a rejected PR.
- Wiring the script into the autonomous skills.
- Refreshing a local issue file after a resume (part of the wiring).
- No migration, no user prompt and no new root folder.

## Testing

`core/spec` covers the section parsing and rendering, the three operations, double writes, pointer preservation, answer retention, the edge cases above, the unchanged `SpecHubPointer` behavior and the failed-write output. No test calls GitHub.

## Autonomous decisions

- **Script engine:** native-only, following the `issue-body-push` convention.
- **Operations:** separate `write`, `read` and `resume`, so the resume step in the spec is deterministic too.
- **Comment answers:** passed in by the caller (assumption: smallest scope).
- **Answer retention on rewrite:** kept for unchanged questions (assumption: easiest to revert, loses no user input).
- **Section format:** quoted question lines and numbered `###` entries, so parsing is unambiguous.
- **Machine output:** one JSON `ENTRY=` line per question, since questions and answers can span lines.
- **Dropped answered entries:** kept on rewrite (assumption: loses no user input).
- **Section vs. comment answer:** the section wins (assumption: easiest to revert).
- **Unparseable section:** fail closed rather than discard text (assumption).
- **Resume and unanswered questions:** the section is removed and the caller writes the unanswered ones again, as the hub states.
- **Single fetch:** transform and push the same fetched body, to narrow the window for losing a concurrent edit.
