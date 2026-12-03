# Dispatch prompts: commit-and-push wording and the no-workaround rule
Edit `auto-fix-issue/steps/dispatch_agents.md`:

- **Inline plan** prompt, step 4: change "commit them by running the helper script" to "commit **and push** them by running the helper script". Add a sub-bullet saying `commit_change.sh` always pushes the current branch after committing, so every commit lands on the remote immediately, and that a later fix is a new commit, never an amend.
- **Split plan** prompt, the per-step commit bullet and the argument-meanings section: the same commit-and-push wording.
- Add the rule against changing script behaviour (see the Notes in `../skill-writer.md`) to **both** prompt variants, as its own numbered item or a closing paragraph before "Do not ask for confirmation". It must cover `git` and every pipeline script (`commit_change.sh`, `run_checks.sh`, …), not just the push. In the same place, say what to do if `commit_change.sh` fails on push after committing: report the error verbatim, never retry with a raw `git push`.
- Add an architect-facing paragraph outside the quoted prompts, near the top where the prompt is introduced. It says the architect must never add instructions that ask a specialist for behaviour a pipeline script does not support, e.g. "do not push" or "commit without pushing". To look at changes before they are published, use the Step 5 review of the already-pushed commits; fixes go out as new commits.
- The paragraph about the architect doing the work itself (no agent split) at the top of the file: mention that the architect's own `commit_change.sh` calls push too.

## Files to Change
- `auto-fix-issue/steps/dispatch_agents.md` — commit-and-push wording in both prompt variants, the rule against changing script behaviour in both, the push-failure handling, and the architect-facing paragraph.
