# Config specs

Split `KeyRegistryDefaults_spec.js` (326 lines) and `NamespacedBooleanKeyConfig_spec.js` (314 lines). The coverage check of the former must still see both the Node and shell case keys, so it imports both case sets. Move its header comment to the factories. Keep the fake `HOME`, `CLAUDE_CONFIG_DIR`, `PATH` and the 30 s timeouts.

## Files to Change
- `spec/support/factories/keyRegistryDefaultsNodeCases.js` — new: `nodeCases` and its builders.
- `spec/support/factories/keyRegistryDefaultsShell.js` — new: fake `gh`/`curl`/`sleep`, temp dir hooks, `shellCases`; use `REPO_ROOT` from `spec/support/utils/runCommand.js`. `registryDefault` lives here or in the Node factory, not in both.
- `spec/lib/utils/config/KeyRegistryDefaults_spec.js` — removed.
- `spec/lib/utils/config/KeyRegistryDefaults/node_defaults_spec.js` — coverage check, `Node defaults`, `arcanum-split-issue keys`.
- `spec/lib/utils/config/KeyRegistryDefaults/shell_defaults_spec.js` — `shell defaults`.
- `spec/support/factories/namespacedBooleanKeyConfigFixture.js` — new: hooks returning the paths, lock, stub registry and config, plus `writeJson`, `readJson` and a builder for the config with no global location.
- `spec/lib/utils/config/NamespacedBooleanKeyConfig_spec.js` — removed.
- `spec/lib/utils/config/NamespacedBooleanKeyConfig/file_routing_spec.js` — `is a BooleanKeyConfig` and `file routing`.
- `spec/lib/utils/config/NamespacedBooleanKeyConfig/get_spec.js` — the three `#get` blocks.
- `spec/lib/utils/config/NamespacedBooleanKeyConfig/set_toggle_spec.js` — `#set` and `#toggle`.
