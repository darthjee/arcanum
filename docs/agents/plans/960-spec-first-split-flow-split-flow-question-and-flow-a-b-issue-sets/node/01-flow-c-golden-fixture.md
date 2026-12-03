# Capture the Flow C golden fixture

Before any split code changes, add a spec that pins down what a Flow C split sends to GitHub today. It covers spec #1 and `testing.md` acceptance mapping #1.

- Seed a repo (`gitFixtureRepo`) with a parent id and two or three sub-issue drafts, written the way `create_sub_issue_file` writes them (`# <title>` H1 plus body).
- Run the native `arcanum-split-issue-push-sub-issues` command under `fakeGhBin`, then run `create_sub_issue` for one file as the recovery path.
- Record every `gh` invocation (argv plus body content) and compare it with a committed fixture captured from this run.
- Also assert that no body contains a `**Spec hub:** ` line and that no call hits `dependencies/blocked_by`.
- Later steps never edit this fixture. If it has to change, Flow C has regressed.

Commit this step on its own, as the first commit of the implementation.

## Files to Change

- `core/spec/lib/commands/arcanum-split-issue/FlowCGolden_spec.js` — new golden spec.
- `core/spec/fixtures/arcanum-split-issue/flow-c-golden.json` (or the folder the existing fixtures use) — recorded `gh` calls and bodies.
