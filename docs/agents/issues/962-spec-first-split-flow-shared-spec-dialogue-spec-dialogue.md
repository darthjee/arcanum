# Issue: Spec-first split flow: shared spec dialogue (spec_dialogue)

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [dialogue.md#options](docs/agents/specs/spec-first-split-flow/dialogue.md#options), [dialogue.md#rules](docs/agents/specs/spec-first-split-flow/dialogue.md#rules), [interaction.md#the-resolver-dialogue](docs/agents/specs/spec-first-split-flow/interaction.md#the-resolver-dialogue) · tests: [testing.md#interaction](docs/agents/specs/spec-first-split-flow/testing.md#interaction) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #5, #10

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

Build the shared resolver dialogue `arcanum/_lib/spec_dialogue.sh "$REPO_PATH" <issue_id> --context discuss|plan|split`. It is one native-only, TTY-first master script with an `AskUserQuestion` fallback. It offers the options of `dialogue.md`, including Restore, Fix and Repoint, and performs their deterministic actions itself. It also ships the one shared skill-prose step that callers use to drive it.

Its two blockers have already shipped: the shared spec resolver (#961, `core/lib/utils/spec-hub/SpecResolver.js`) and the push guard (#964, `SpecPushGuard`, `issue-body-push`).

## Problem
`discuss-issue`, `plan-issue` and `arcanum-split-issue` all need to react when an issue's spec pointer resolves to `not_ready`. The causes are a missing or partial spec, an invalid pointer, or a renamed topic. Without one shared script:

- each skill would re-implement the option menu, the git-evidence messages and the Restore, Fix and Repoint actions in prose;
- the options could drift between skills;
- changes to the pointer could bypass the push guard.

## Expected Behavior
- On `none` or `ready`, the script does not prompt. It prints `STATE=`, plus `HUB=` and one `PART=` line per part on `ready`.
- On `not_ready`, it shows the contradiction message with the git evidence and prompts on `/dev/tty`. It offers exactly the options `dialogue.md` defines for that reason and evidence, plus Chat:
  - Restore appears only when a deletion commit exists.
  - Repoint appears only when the evidence carries `renamed_to`.
- It follows the output contract in `interaction.md` → "The resolver dialogue": exits `0`, `2`, `3`, `4`, `1` and `130`, and the `CHOICE=`, `PATH=`, `COMMIT=`, `RESTORED=` and `OPTION=` lines.
- It handles every edge case listed there.

### Acceptance criteria
- (spec #5) An issue whose pointer file was deleted produces the deletion commit and the restore option.
- (spec #10) Without a TTY, both the split's flow question and the resolver dialogue fall back to a single `AskUserQuestion` with the same options the TTY prompt shows.
- `spec_dialogue` follows the flow, actions, choices and output contract of `interaction.md` ("The resolver dialogue") for all three contexts.

## Solution
These decisions close the points `interaction.md` leaves open, or that sit between this issue and its siblings. The spec still wins on technical detail.

### Deliverables
- **node:**
  - the native-only `spec-dialogue` command in `core/lib/commands/shared/`, built on `core/lib/utils/io/TtyPrompt.js`, calling `SpecResolver` in-process;
  - the thin shim `arcanum/_lib/spec_dialogue.sh` (`engine_dispatch --native-only`);
  - the `arcanum/_lib/migration-status.json` entry, the command spec (`FakeTty`, `gitFixtureRepo`, `fakeGhBin`) and the bin-level routing spec.
- **skill-writer:** one shared skill-prose step, `discuss-issue/steps/spec_dialogue.md`, that owns the caller side once:
  - calling the script;
  - mapping exits `0`, `2`, `3`, `4` and `130`;
  - building the single `AskUserQuestion` from the `OPTION=` lines;
  - treating a free-text "Other" answer as Chat, except in Fix or Add the pointer, where it is the path;
  - the re-invocations `--restore`, `--fix-path`, `--repoint` and `--add-pointer-path`;
  - reporting `RESTORED=` files.

  #963 (discuss-issue, plan-issue) and #967 (split) only link to this step through a cross-skill reference, and decide what to do with `write`, `proceed`, `normal_split` and `abort`. This is how the options and fallbacks stay defined in one place and cannot drift.

### Repoint re-invocation argument
- After Chat (exit `3`), Repoint is re-invoked with a bare `--repoint` flag that takes no value.
- The script re-runs the resolver and takes the target from the evidence's `renamed_to`. Neither the agent nor the user ever supplies the path.
- If the fresh evidence no longer carries `renamed_to`, the script exits `2` with the reason.
- Output is unchanged: `CHOICE=repoint`, `PATH=<new>`, then the post-action state lines.
- `--restore <commit>` is accepted only when `<commit>` equals a deletion commit in the fresh evidence. Otherwise the script exits `2`.

### Split context (boundary with #967)
- This issue implements the whole `--context split` behaviour of the script:
  - "Proceed without the spec" is labelled "Run a normal split instead" and returns `CHOICE=normal_split`.
  - The anomaly menu offers Add the pointer, Run a normal split and Abort.
  - Add the pointer reads the path through the same validated input as Fix (`--add-pointer-path <p>` on re-invocation, exit `2` on rejection). It is pushed through the push guard without `--allow-pointer-change`, because it is an addition. Then the resolver re-runs. Output: `CHOICE=add_pointer`, `PATH=`, then the post-action state lines.
- The script never needs the implementation-split label's name, which #965 defines. The caller passes `--implementation-split` when the issue carries that label. With that flag and no pointer, the script shows the anomaly menu. Without it, a pointer-less issue is `STATE=none` as usual. So this issue is not blocked by #965.
- #967 owns reading the label and wiring the script into `arcanum-split-issue`.

### Write in `invalid`
- Following `dialogue.md#options`, Write is not offered for `invalid`. The options there are Fix, Proceed and Abort.
- The rule that "in `invalid` the path has to be defined" is met through Fix. After Fix, the resolver re-runs. If the fixed path does not exist yet, the new state is `not_ready`/`missing`, and that prompt offers Write with `PATH=` taken from the now-valid pointer.
- No separate path input exists for Write.

### Push guard reuse
- Fix, Repoint and Add the pointer call the push guard in-process, reusing `SpecPushGuard` and `GithubIssueService` as `IssueBodyPush` does. A helper extracted from `IssueBodyPush` is preferable to duplicating it. They do not shell out to `issue_body_push.sh`.
- A guard refusal or `gh` error exits `1`, leaves the issue unchanged and skips the resolver re-run.

### Out of scope
- Consuming the dialogue in `discuss-issue`, `plan-issue` and `auto-plan-issue` (#963).
- Detecting the implementation-split label and wiring the split (#967).
- The split's flow question `spec_flow_prompt.sh` (#960). It shares only the no-TTY parity example for criterion #10.
- No per-repo migration is needed.

### Dependencies
- **Blocked by:** #961 (shared spec resolver) and #964 (push guard), both closed.
- **Blocks:** #963, #967 and #946 (fold).

## Benefits
- The resolver options are defined in one place, so they cannot drift between skills.
- Every change to a pointer goes through the push guard.
- Option and config logic stays out of skill prose.
