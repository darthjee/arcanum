# Split the shim routing specs

Reuse the existing shared examples. Each new file repeats the original top-level `describe` title. Move helpers used by more than one new file into a factory per original spec.

- `monitorIssuesEngineDispatch`: `config_and_queue_spec.js` (usage errors, `config.sh`, `rewrite_queue.sh`) and `monitor_issues_spec.js`.
- `autoFixAllEngineDispatch`: `config_and_queue_spec.js` (`config.sh`, both `queue.sh` blocks) and `git_remote_spec.js`.
- `initClaudeLabelsEngineDispatch`: `write_label_config_spec.js` and `sync_labels_spec.js` (both `sync_labels.sh` blocks and the usage errors).
- `autoFixAllGithubParity/engine_dispatch_spec.js`: sibling files `engine_dispatch_routing_spec.js` (lines 58-230) and `engine_dispatch_subcommands_spec.js` (the rest).

## Files to Change
- The four original spec files — removed.
- `spec/bin/monitorIssuesEngineDispatch/`, `spec/bin/autoFixAllEngineDispatch/`, `spec/bin/initClaudeLabelsEngineDispatch/` — new specs.
- `spec/bin/autoFixAllGithubParity/engine_dispatch_*_spec.js` — new.
- `spec/support/factories/` — one new setup file per original spec, where needed.
