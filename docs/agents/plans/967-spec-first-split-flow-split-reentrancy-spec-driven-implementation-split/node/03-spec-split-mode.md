# spec-split-mode command

Relies on: [reentrancy.md#mode-trigger](../../../specs/spec-first-split-flow/reentrancy.md#mode-trigger), [reentrancy.md#readiness-gate](../../../specs/spec-first-split-flow/reentrancy.md#readiness-gate), [reentrancy.md#inputs](../../../specs/spec-first-split-flow/reentrancy.md#inputs), [reentrancy.md#trust-boundaries](../../../specs/spec-first-split-flow/reentrancy.md#trust-boundaries), and the resume conflict in [interaction.md#edge-cases](../../../specs/spec-first-split-flow/interaction.md#edge-cases).

Add `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode.js` (native-only, `context: 'repo'`), with the subcommands `detect`, `gate`, `set` and `hint`, and the outputs exactly as in [plan.md](../plan.md#spec_split_modesh-repo_path-id-subcommand-native-arcanum-split-issue-spec-split-mode). Inject `GithubIssueService`, a `SpecResolver` factory and the filesystem, following `ArcanumSplitIssueSpecFlowLink`.

- **detect:**
  - Fetch the issue with `getIssue`, parse the body with `SpecHubPointer.parse` and the labels with `SpecTypeLabels.typesOf`.
  - Pick the mode from the table: implementation-split label with a valid pointer → `spec_driven`; no label with a pointer → `normal_pointer`; label without a pointer → `anomaly`; neither → `normal`.
  - An **invalid** pointer counts as present. The gate or the shared dialogue handles it, and detect never silently treats it as `normal`.
  - When the manifest records `specs-first`/`specs-inline` and the mode is `normal_pointer` or `spec_driven`, print `OVERRIDE=<flow>` and replace the manifest through `setMode`.
  - On `normal`, leave any existing manifest alone, so a Flow A/B resume keeps working.
- **gate:**
  - Requires `mode === 'spec_driven'` in the manifest (exit 2 otherwise).
  - Run `SpecResolver.resolve(body)`. On `not_ready`, print `STATE=not_ready` and `REASON=`.
  - On `ready`, read the hub text (the resolver's `hub` path only) and parse it with `SpecHubMetadata`. Print `HUB_STATUS=`, then `READY=yes` when the Status is `Ready`, otherwise `READY=no`.
  - With `READY=no`, list the open enhancement blockers: `getBlockedBy(id)` filtered to `state === 'open'` and labels containing the enhancement type label, from the same repository only. Print one `OPEN_ENHANCEMENT=<n>` line each.
- **set:** see plan.md. `normal_pointer` requires a valid pointer on the live issue.
- **hint:**
  - Call `getParent(id)`. With no parent, or no section starting `Implementation breakdown`, print `HINT=none`.
  - Otherwise print `HINT_PARENT=<n>`, `HINT_BEGIN`, the body with terminal escapes stripped (reuse `SpecDialogueMenu.clean` or the same stripping rule), and `HINT_END`.
  - Never interpret the text.

Errors map to `STATUS=failed` and `ERROR=<cleaned message>` with exit 1, and usage errors to exit 2, following `ArcanumSplitIssueSpecFlowDraft`.

Specs, in `ArcanumSplitIssueSpecSplitMode_spec.js`, against `fakeGithubWorld` plus a temp repo with a fixture hub:
- every row of the mode table, including the invalid-pointer case;
- the override line and the manifest rewrite;
- `normal` keeps a Flow A manifest;
- gate: ready + `Ready`, ready + `Drafting` with two open enhancement blockers and one closed, `not_ready` missing;
- `set` both modes, and `set normal_pointer` without a pointer (exit 2);
- hint: no parent, a parent without the section, a parent with the section and an embedded escape sequence.

Extend `core/spec/support/factories/fakeGithubWorld.js` with the parent relationship and labels on blockers, if it lacks them.

## Files to Change
- `core/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode.js` — new command.
- `core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode_spec.js` — new.
- `core/spec/support/factories/fakeGithubWorld.js` — parent and blocker labels.
- `core/spec/support/fixtures/arcanum-split-issue/spec-driven/` — fixture hub (`specs.md` with Status, Folded by and a Fold map with `drop` rows) and two parts.
