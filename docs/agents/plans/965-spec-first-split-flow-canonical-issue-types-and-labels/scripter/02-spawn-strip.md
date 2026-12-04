# Strip type labels in the bash spawn path
In `arcanum/_lib/spawn_issue_shell.sh`:
- Source `spec_type_labels.sh` next to `tags.sh`, with the same `# shellcheck source=` comment style.
- In the label carry-over loop (the "Labels (best-effort): parent's labels, pipeline tags stripped, plus Spawned" block), skip a parent label when `_tag_for_label` maps it **or** `_is_spec_type_label` matches it. Everything else is unchanged: `Spawned` is always added, and a failed parent-label fetch still falls back to `Spawned` only.
- Update the header comment (step 3 of its numbered description) to say that spec type labels are also stripped, so a sub-issue never inherits a spec type label.

This must match the Node change in `LabelApplicator.js`, which the node agent makes.

## Files to Change
- `arcanum/_lib/spawn_issue_shell.sh`: source the list, strip type labels, update the header comment.
