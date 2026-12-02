# Cover the keys in the defaults drift spec

`core/spec/lib/utils/config/KeyRegistryDefaults_spec.js` ("covers every registry key that has a default") fails once shared registers the two keys, unless each has a case. Add two entries to `nodeCases` (line ~76):

- `'arcanum-split-issue.spec_flow': async () => DEFAULT_SPEC_FLOW`
- `'arcanum-split-issue.ask_spec_flow': async () => DEFAULT_ASK_SPEC_FLOW`

Import both from `core/lib/utils/config/SplitFlowConfig.js`. Optionally, cover the observable behaviour too: `new SplitFlowConfig(...).resolve(repoPath)` with no config. Either way, the registry defaults (`"none"`, `true`) must equal the exported constants.

## Files to Change
- `core/spec/lib/utils/config/KeyRegistryDefaults_spec.js` — two `nodeCases` entries and the import.
