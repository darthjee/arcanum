# Issue: Spec-first split flow: split flow question and Flow A/B issue sets

**Spec hub:** [docs/agents/specs/spec-first-split-flow/specs.md](docs/agents/specs/spec-first-split-flow/specs.md)
**Implements:** [flows.md#the-three-flows](docs/agents/specs/spec-first-split-flow/flows.md#the-three-flows), [interaction.md#flow-choice-persistence](docs/agents/specs/spec-first-split-flow/interaction.md#flow-choice-persistence), [interaction.md#the-splits-flow-question](docs/agents/specs/spec-first-split-flow/interaction.md#the-splits-flow-question) · tests: [testing.md#interaction](docs/agents/specs/spec-first-split-flow/testing.md#interaction) · acceptance: [acceptance.md](docs/agents/specs/spec-first-split-flow/acceptance.md#acceptance-criteria) #1, #2, #8, #9, #10

## Description
Part of #945, the implementation split of the spec-first split flow (epic #938). The linked spec sections are the source of truth: the spec wins on technical detail, this issue on scope.

The native-only `spec_flow_prompt` master script (TTY-first, with Chat and the `AskUserQuestion` fallback), its wiring into `arcanum-split-issue/steps/discuss.md`, the derived flow choice and resume handling, and the normal split producing the Flow A and Flow B issue sets, each carrying the pointer. It owns every issue template those sets use, including the fold-issue template. The flow choice is derived, not stored.

Likely agents: node, skill-writer.

### Scope
**In:**
- `spec_flow_prompt`: a native-only `core/lib` command on `TtyPrompt.js`, with a thin `arcanum-split-issue/scripts/spec_flow_prompt.sh` shim (`engine_dispatch --native-only`), a `migration-status.json` entry and a bin-level routing spec.
- Wiring the prompt into `arcanum-split-issue/steps/discuss.md`, at the start of the discuss step after the repository checklist is read, with every exit code handled (`0`, `3` Chat, `4` `AskUserQuestion` fallback, `1` failure, `130` dismissal treated as declined).
- Resume handling: a flow already recorded locally is not asked again.
- Producing the Flow A and Flow B issue sets in a normal split: the issue templates, the pointer, the type labels (from #965) and the "blocked by" edges (through #966's shared helper).
- Every issue template the Flow A and Flow B sets use, under `arcanum-split-issue/templates/` (the per-skill `templates/` convention already used by `discuss-issue`, `init-claude` and `auto-fix-all`): generation, enhancement, implementation-split, implementation and fold.
- Readers rows for `arcanum-split-issue.spec_flow` and `arcanum-split-issue.ask_spec_flow` in `docs/agents/architecture/config-keys.md` (the keys were registered by #959; this issue is their first reader).

**Out:**
- The keys themselves, the setup wizard and the checklist wording (#959, done).
- The label names and their creation (#965), and the dependency helper plus the queue enforcement (#966).
- The spec-driven split and the forced Flow C for a pointer-carrying issue, including skipping the question in those cases (#967).
- The resolver dialogue (#962). This issue owns only the split-question half of spec criterion #10; the shared `OPTION=` example covers both scripts once both exist.
- Any migration (see "Migration").

The issue stays a single issue: #967 and #946 already depend on it as one unit, and its parts share one draft format and one test fixture.

### Dependencies
- **Blocked by:** Spec-first split flow: canonical spec-hub pointer and shared parser; Spec-first split flow: split flow config keys and checklist wording; Spec-first split flow: canonical issue types and labels; Spec-first split flow: "blocked by" ordering at queue entry and pop.
- **Blocks:** Spec-first split flow: split reentrancy (spec-driven implementation split); #946 (fold).
- The "blocked by" links are created by #945 after the push.

### Readiness
Blocked by #958 and #959 (both closed), and by #965 and #966 (still open). Planning can start; implementation waits for #965 and #966.

## Expected Behavior
- (spec #1) Running a split in Flow C produces exactly today's output, byte for byte in structure.
- (spec #2) Running a split in Flow A produces the four ordered issue types, each carrying the pointer to the same hub path.
- (spec #8) A consumer repository that has not migrated still receives the new question from the skill.
- (spec #9) With `arcanum-split-issue.ask_spec_flow: false`, the split skips the flow question, applies `spec_flow` and names the applied flow and its source.
- (spec #10) Without a TTY, both the split's flow question and the resolver dialogue fall back to a single `AskUserQuestion` with the same options the TTY prompt shows.
- `spec_flow_prompt` follows the output contract and edge cases of `interaction.md` ("The split's flow question"), with a bin-level routing spec.
- A Flow A or Flow B split produces its issue set with the pointer at the canonical spot and the edges from `ordering.md` ("Edges per flow").

## Solution
### Design decisions
- **Hub path for Flow A and Flow B.** It is agreed as a topic of the split dialogue, right after the flow question. The proposed default is `docs/agents/specs/<topic>/specs.md` (index plus parts), with `<topic>` derived from the parent's title in kebab case. The single-file shape `docs/agents/specs/<topic>.md` is also accepted. The path is validated with the shared parser (`core/lib/utils/spec-hub/SpecHubPointer.js`, #958) and its hub-shape rule. A rejected path is asked again and never written, the same rule `reentrancy.md` uses for "Add the pointer".
- **Pointer placement.** Every generated sub-issue body in Flow A and Flow B has the pointer as its first line (the "no H1" shape in `pointer.md`), written by the templates. The split **parent** never gets a pointer: one would make a later split of the same parent fall under `reentrancy.md`'s forced Flow C.
- **Referencing the fold issue from the generation issue.** The fold issue's number is not known when the generation issue's body is drafted, because sub-issues are pushed in count order. The generation template therefore does not hard-code it. It tells the implementer to set the hub's `**Folded by:**` to "the sub-issue of #<parent> that carries the fold type label". No body is edited after the push, so the push guard is never involved.
- **Issue-set shape.** Flow A creates generation, then enhancement × N (N ≥ 0), then implementation-split, then fold. Flow B creates generation, then enhancement × N (N ≥ 0), then implementation × N (N ≥ 1), then fold. A Flow B split that ends up with zero implementation issues is refused in the dialogue, with a suggestion to switch to Flow A. Sub-issue drafts are numbered in this order, so the count order matches the dependency order.
- **Alternatives.** The spec's rejected alternatives stand: chat-only, a config-only script with a free-text chat question, a flow note in the parent body, and an explicit flow label or state-file entry.

### Local flow record
- During a split session, the flow choice, the hub path and each sub-issue draft's type live in an **untracked sidecar manifest**, `docs/agents/issues/<id>.split.json`, shaped `{ "flow": "...", "hub": "...", "types": { "<draft file>": "<type>" } }`.
- Only scripts read and write it, never skill prose:
  - `spec_flow_prompt` records the decided flow on exit `0`.
  - A `--set <flow>` mode records an answer reached through Chat (exit `3`) or the `AskUserQuestion` fallback (exit `4`), validated against the enum.
  - On resume, the skill calls `spec_flow_prompt.sh "$REPO_PATH" --issue <id> --recorded`, which only reads the manifest and prints `FLOW=<flow>` (empty when nothing is recorded), never prompting. When a flow is recorded, the prompt itself is not run (`interaction.md`, "When it runs").
  - `--set` and `--recorded` are extra modes beside the prompt. The prompt mode's output contract in `interaction.md` ("Output contract") is unchanged, including the `SOURCE=` enum.
- The parent draft never holds the flow, because `discuss.md` publishes it to GitHub. This follows the spec's rejection of a flow note in the parent body.
- After a successful push and post-push linking, the manifest is deleted, so from then on the flow is derived, not stored. It is kept after a failure, for resume.
- Rejected:
  - a marker line in each sub-draft, stripped at push: a resume before any sub-draft exists would ask the question again;
  - a `.claude/state` entry: too close to the spec's rejected state-file entry.

### Post-push labels and edges
- After `push_sub_issues`, `push.md` calls a new **native-only** command, `arcanum-split-issue/scripts/spec_flow_link.sh "$REPO_PATH" <id>`, only when the manifest records Flow A or Flow B.
- It reads `CREATED=` and the manifest, applies each sub-issue's type label (from #965), and creates exactly the `ordering.md` edges for the flow through #966's shared helper.
- It is idempotent: a re-run adds only what is missing.
- The dual entrypoints `push_sub_issues` and `create_sub_issue` stay untouched, so Flow C never reaches new code and spec #1 holds by construction.
- `testing.md`'s "push-script test" for spec #2 is read as a test of this push-step command, run under `fakeGhBin` against a Flow A manifest.
- Rejected: adding labels and edges inside the dual push scripts. That needs shell and native parity for a native-era feature, and it touches Flow C's code path.

### Edge cases
On top of `interaction.md` ("Edge cases"), which this issue implements as written:
- **Continuing an already-split parent** (`fetch.md`'s Continue path): the question is asked as usual. The flow belongs to one split run, so earlier sub-issues are not used to infer it.
- **Push failure partway through:** the post-push labelling and linking is idempotent. A re-run adds only missing labels and edges, and a dependency that already exists counts as success.
- **Hub path rejected:** asked again, with no attempt cap. Abandoning the split ends it as declined.

### Backward compatibility
- With no config, the question is asked with `none` (Flow C) pre-selected. Choosing it keeps the GitHub output identical to today's: no pointer, no type labels, no `dependencies/blocked_by` calls.
- The chat output gains the question (or, with `ask_spec_flow: false`, one line naming the flow and its source). This is expected, and spec #1 is about the produced issues, not the chat transcript.
- Unmigrated consumer repositories get the question from the skill itself (spec #8).

### Testing strategy
- **Golden fixture first.** The first commit of the implementation captures the Flow C fixture (the recorded `gh` calls and bodies under `fakeGhBin`) **before** any split code changes, as `testing.md` ("Acceptance mapping" #1) requires. The test also asserts no pointer line and no `dependencies/blocked_by` calls.
- **Flow A test:** under `fakeGhBin`, it asserts the four types in order, the type labels, the identical pointer on line 1 of every body, and exactly the `ordering.md` Flow A edges as recorded REST calls (spec #2). A Flow B test does the same for the Flow B edges.
- **`spec_flow_prompt` command spec:** no config prompts on `FakeTty` with `none` pre-selected (spec #8); `ask_spec_flow: false` across tiers with `isolatedGlobalConfig` gives `FLOW=` plus `SOURCE=local|repo|global|default` and never reads `FakeTty` (spec #9); exit `4` gives `FALLBACK=chat`, `DEFAULT=` and `OPTION=` lines equal to what the TTY rendered (spec #10, split half); an invalid `spec_flow` warns and always asks; a non-boolean `ask_spec_flow` counts as `true`; EOF and SIGINT give `130` and a dismissal.
- **Bin-level routing spec** for the shim in every `engine.mode`: `core/spec/bin/<camelName>EngineDispatch_spec.js`.
- **Skill prose** (the resume conflict, hub-path re-ask, Chat recording) has no automated test, as `testing.md` ("Interaction") already records.

### Performance & security
- The prompt shows no issue-derived strings. Checklist guidance is shown in chat, not on the TTY.
- The only user-supplied path is the hub path, and it goes through the shared parser and its allowlist before it is written anywhere.
- The command makes no network calls. The post-push step makes one label call per sub-issue plus one REST call per edge.

### Migration
None. No migration writes either key (`interaction.md`, "Compatibility and migration"). The `next/003` wording is #959's, and the per-repo migration is #969's.

### Agents
- **node:** the `spec_flow_prompt` command, its shim, the `migration-status.json` entry, the routing spec, the command spec, the Flow C golden fixture, the Flow A/B tests, the split manifest and the `spec_flow_link` command (see "Local flow record" and "Post-push labels and edges").
- **skill-writer:** `discuss.md`, `split.md` and `push.md` wiring, `SKILL.md`, and the templates under `arcanum-split-issue/templates/`.
- **architect:** the `config-keys.md` Readers rows.
