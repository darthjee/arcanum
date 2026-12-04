# Bash parity, bash strip and migration specs
These specs run the scripter's bash files, so they pass only once those files exist.

1. **Parity**: `core/spec/lib/utils/spec-hub/SpecTypeLabelsShellParity_spec.js`.
   - Run `bash -c 'source arcanum/_lib/spec_type_labels.sh; printf "%s\n" "${SPEC_TYPE_LABEL_PAIRS[@]}"'` and assert that the output equals `SpecTypeLabels.TYPES.map(({ name, color }) => \`${name}:${color}\`)`, in order.
   - Assert that `_is_spec_type_label` exits 0 for every name and for an upper-cased name, and 1 for `Split`, `enhancement` and `Epic`.
   - Source `init-claude/scripts/lib/label_config.sh` and assert that every pair is in `DEFAULT_LABEL_PAIRS`. Also check any native init-claude default list the scripter reports.
2. **Bash spawn strip**: extend the spawn-issue bash coverage.
   - Use the existing spawn spec support (`spawnIssueParity_spec.js` setup, `fakeGhBin` with `FAKE_GH_CALL_LOG`), or add a focused spec that runs `arcanum/_lib/spawn_issue_shell.sh` directly.
   - Give the parent labels that include `Spec Split`, and assert that the recorded `gh issue edit --add-label` call carries no type label but does carry `Spawned`.
   - If `fakeGhBin` cannot yet return parent labels for `gh issue view --json labels`, or cannot fake `gh issue create`, add that support there and document it in its header comment, following the existing `FAKE_GH_*` env-var pattern.
3. **Migrations**: `core/spec/bin/migrationsSpecTypeLabels_spec.js`, modelled on `migrationsEpicLabel_spec.js`.
   - `repo` migration:
     - creates all five labels with the canonical colours when `FAKE_GH_REPO_LABELS` is empty;
     - creates only the missing ones when some exist, including one in different casing (`spec fold`);
     - never calls `label edit`;
     - on a re-run with all five present, makes no `label create` call.
   - `local` migration:
     - adds the five pairs to an existing `init-claude-config.json`;
     - leaves an entry with the same name in different casing untouched;
     - does nothing when the file is missing.
   - `config` prints `{"skippable": true}` for both.

## Files to Change
- `core/spec/lib/utils/spec-hub/SpecTypeLabelsShellParity_spec.js`: new parity spec.
- `core/spec/bin/spawnIssueParity_spec.js`, or a new focused spawn-shell spec: the bash type-label strip case.
- `core/spec/support/utils/fakeGhBin.js`: only if the strip case needs new fake behaviour.
- `core/spec/bin/migrationsSpecTypeLabels_spec.js`: new migration contract spec.
