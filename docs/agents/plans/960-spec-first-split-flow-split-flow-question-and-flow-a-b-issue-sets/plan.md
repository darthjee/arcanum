# Plan: Spec-first split flow: split flow question and Flow A/B issue sets

Issue: [960-spec-first-split-flow-split-flow-question-and-flow-a-b-issue-sets.md](../../issues/960-spec-first-split-flow-split-flow-question-and-flow-a-b-issue-sets.md)

## Overview

Add the split's flow question to `/arcanum-split-issue` and make a normal split produce the Flow A and Flow B issue sets. Three native-only `core/lib` commands do the deterministic work. `spec-flow-prompt` asks the question and records the answer. `spec-flow-draft` records the hub path and each draft's type, stamps the pointer and checks the set's shape. `spec-flow-link` applies the type labels and the "blocked by" edges after the push. All three share one untracked sidecar manifest. The skill prose only wires these calls in. Flow C never reaches new GitHub code, so spec #1 holds by construction. A golden fixture captured before any change proves it.

Implementation is blocked by #965 (type label names) and #966 (the dependency helper). Planning does not wait for them. `spec-flow-link` consumes both through the contracts below.

## Agents involved

- [node](node.md): the three `core/lib` commands, the shared manifest class, `commands.js` registration, every spec (golden fixture first) and the routing specs.
- [scripter](scripter.md): the three `--native-only` shims and their `migration-status.json` entries.
- [skill-writer](skill-writer.md): the `templates/` folder, plus the wiring in `discuss.md`, `split.md`, `push.md` and `SKILL.md`.

The architect (coordinator) also updates `docs/agents/architecture/config-keys.md`. See [Coordinator follow-up](#coordinator-follow-up).

## Shared contracts

### Split manifest (owned by node; only scripts touch it)

- Path: `<repo>/docs/agents/issues/<id>.split.json`. It is untracked, like the drafts beside it. It never matches the push glob `<id>_[0-9][0-9]*_*`, because it uses `.` and not `_` after the id.
- Shape: `{ "flow": "specs-first|specs-inline|none", "hub": "<hub path>|null", "types": { "<draft file name>": "<type>" } }`.
- Type enum: `generation`, `enhancement`, `implementation-split`, `implementation`, `fold`.
- Lifecycle:
  - Created by `spec-flow-prompt` on exit `0` or by `--set`.
  - Deleted by `spec-flow-link` after a successful Flow A or Flow B link, or straight away when the flow is `none` or no manifest exists.
  - Kept after any failure, for resume.

### `arcanum-split-issue/scripts/spec_flow_prompt.sh` (command `arcanum-split-issue-spec-flow-prompt`, status `host-only`)

```text
spec_flow_prompt.sh <repo_path> --issue <id>                  # prompt mode
spec_flow_prompt.sh <repo_path> --issue <id> --recorded       # read-only
spec_flow_prompt.sh <repo_path> --issue <id> --set <flow>     # record a Chat or fallback answer
```

Prompt mode follows `interaction.md` ("Output contract") exactly. On exit `0` it also writes `flow` to the manifest.

| Exit | stdout | Notes |
| --- | --- | --- |
| `0` | `FLOW=<flow>` then `SOURCE=prompt\|local\|repo\|global\|default` | `SOURCE` is `prompt` when the TTY was answered. Otherwise it is the tier of `spec_flow` (`ask_spec_flow=false`, no TTY read). |
| `3` | `CHOICE=chat` | Nothing recorded. |
| `4` | `FALLBACK=chat`, `DEFAULT=<flow>`, then one `OPTION=<value>\|<label>` line per option, in TTY order: `specs-first`, `specs-inline`, `none`, `chat` | The labels are exactly the strings the TTY menu rendered. Nothing recorded. |
| `1` | error on stderr | Usage or config errors. |
| `130` | nothing | EOF, Ctrl-D, a TTY closed mid-prompt, or SIGINT. A dismissal, not a failure. Nothing recorded. |

- **Invalid `spec_flow`:** a stderr warning (from `SplitFlowConfig`), `none` pre-selected, and the question is always asked, even with `ask_spec_flow=false`. With no TTY that means exit `4`.
- **Non-boolean `ask_spec_flow`:** a warning, then treated as `true`.
- `--recorded` prints `FLOW=<flow or empty>` and `HUB=<path or empty>`, then exits `0`. It never prompts and never reads config.
- `--set <flow>` validates against the enum, writes `flow`, prints `FLOW=<flow>` and exits `0`. An invalid value exits `2` with the reason on stderr.

### `arcanum-split-issue/scripts/spec_flow_draft.sh` (command `arcanum-split-issue-spec-flow-draft`, status `docker`, no `--needs`)

```text
spec_flow_draft.sh <repo_path> <id> suggest-hub "<parent title>"
spec_flow_draft.sh <repo_path> <id> hub <hub_path>
spec_flow_draft.sh <repo_path> <id> type <draft_file> <type>
spec_flow_draft.sh <repo_path> <id> check
```

- `suggest-hub`: prints `HUB=docs/agents/specs/<topic>/specs.md`, where `<topic>` is the title in kebab case (`[a-z0-9]+(-[a-z0-9]+)*`). Exit `0`. It writes nothing.
- `hub`: validates the path with `SpecHubPointer` (allowlist plus hub shape: `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`).
  - Valid: writes `hub`, prints `HUB=<path>`, exit `0`.
  - Rejected: prints `ERROR=<reason>`, exit `2`, writes nothing.
  - No recorded flow, or a recorded flow of `none`: exit `1`.
- `type`: requires a recorded Flow A or Flow B and a recorded hub (exit `1` otherwise). It validates `<type>` against the enum and the flow: `implementation-split` is Flow A only, `implementation` is Flow B only (exit `2` otherwise).
  - It records `types[<basename>]` and makes sure the pointer line `**Spec hub:** [<hub>](<hub>)` is on line 1 of the draft body, using `SpecHubPointer.insert`.
  - The draft file starts with `# <title>`, the H1 that `create_sub_issue_file.sh` writes. The pointer is stamped at the first non-blank line after it, which is the canonical spot for a body with an H1. The pushed GitHub body loses the H1, so the pointer ends up on line 1 there.
  - Idempotent: an identical pointer is left alone. A different pointer exits `2`.
  - Prints `TYPE=<type>`.
- `check`: lists every `<id>_NN_*` draft in count order and validates the set against the recorded flow.
  - Flow A: `generation`, `enhancement`×N (N ≥ 0), `implementation-split`, `fold`.
  - Flow B: `generation`, `enhancement`×N (N ≥ 0), `implementation`×N (N ≥ 1), `fold`.
  - Every draft is typed, and every typed draft exists.
  - Prints `STATUS=ok` (exit `0`), or `STATUS=invalid` plus one `REASON=<text>` (exit `2`). A Flow B set with zero implementation issues gets its own reason, suggesting Flow A.
  - Flow `none` or no manifest: `STATUS=ok`, exit `0`.

### `arcanum-split-issue/scripts/spec_flow_link.sh` (command `arcanum-split-issue-spec-flow-link`, status `docker`, `--needs=global-config,gh`, `HOME` allowlisted)

```text
spec_flow_link.sh <repo_path> <id> <draft_file>:<new_issue_id>...
```

- Pass one pair per sub-issue created in this run: every `CREATED` pair plus every id recovered through `create_sub_issue.sh`.
- No manifest, or flow `none`: makes no `gh` call, deletes any manifest, prints `FLOW=none` and `STATUS=skipped`, exit `0`. This keeps the Flow C decision inside the script, not the prose.
- Flow A or Flow B:
  - Adds each sub-issue's type label (the type-to-label map from #965).
  - Creates exactly the `ordering.md` "Edges per flow" edges through #966's shared helper.
  - Idempotent: an existing label or dependency counts as success.
  - Success: deletes the manifest, prints `FLOW=<flow>`, `STATUS=ok`, `LABELED=<n>`, `LINKED=<n>`, exit `0`.
  - Failure: prints `STATUS=failed` and `ERROR=<text>`, keeps the manifest, exit `1`. A re-run adds only what is missing.
- Edges, with sub-issues keyed by type from the manifest:
  - Flow B: each enhancement is blocked by the generation issue. Each implementation is blocked by the generation issue and every enhancement. The fold is blocked by every implementation.
  - Flow A: the enhancements as in Flow B. The implementation-split is blocked by the generation issue and every enhancement. The fold is blocked by the implementation-split.

### Contracts consumed from blocking issues (confirm the exact names when #965 and #966 land)

- **#965:** one label per type, plus wherever the type-to-label map lives. `spec-flow-link` reads the map from there and never hard-codes the names.
- **#966:** a shared native helper that creates one "blocked by" edge (`POST /repos/{owner}/{repo}/issues/{n}/dependencies/blocked_by`) and treats "already exists" as success.

### Templates (owned by skill-writer)

- `arcanum-split-issue/templates/{generation,enhancement,implementation-split,implementation,fold}.tmpl.md` are section skeletons with type-specific instructions. They do **not** contain the pointer line, because `spec_flow_draft.sh type` stamps it.
- The generation template tells the implementer to:
  - create the hub at the pointer path;
  - set `Status: Drafting`;
  - set `**Folded by:**` to "the sub-issue of #<parent> that carries the fold type label".

## Coordinator follow-up

- `docs/agents/architecture/config-keys.md`: change both `arcanum-split-issue.*` Readers rows. The reader becomes `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js` (through `SplitFlowConfig.js`), called by `arcanum-split-issue/scripts/spec_flow_prompt.sh`, and the "JS only for now … once the issue lands" wording is dropped.
- Check `docs/agents/architecture/entrypoint-migration-status.md` (or wherever native-only entrypoints are listed) and add the three new entrypoints if that doc enumerates them.
