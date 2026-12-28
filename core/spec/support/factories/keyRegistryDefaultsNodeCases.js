import { DEFAULT_BLOCKED_POLICY } from '../../../lib/commands/auto-fix-all/AutoFixAllQueue.js';
import NextStepPrompt from '../../../lib/commands/shared/NextStepPrompt.js';
import { DEFAULT_ERROR_SLEEP_TIME, DEFAULT_MAX_RETRY_COUNT } from '../../../lib/commands/shared/SpawnIssue.js';
import { DEFAULT_VALUE as BOOLEAN_KEY_DEFAULT } from '../../../lib/utils/config/BooleanKeyConfig.js';
import { DEFAULT_ASK_SPEC_FLOW, DEFAULT_SPEC_FLOW } from '../../../lib/utils/config/SplitFlowConfig.js';
import KeyRegistry from '../../../../shared/lib/config/KeyRegistry.js';
import RepoConfig, { DEFAULT_SAFE_BRANCH } from '../../../../shared/lib/config/RepoConfig.js';
import MergeBodyResolver, { DEFAULT_MERGE_BODY_MODE } from '../../../lib/utils/github/MergeBodyResolver.js';
import { createRepoContextMock } from './repoContextFactory.js';

// Defaults drift spec (issue #777, check 1 of
// docs/agents/architecture/shared-state-and-configuration.md#keeping-it-in-sync):
// every keys.json `default` must equal the default the code actually
// applies. Node defaults are compared through their exported constants
// (or, where the default is only implicit, the reader's observable
// result with no config present).

export const registry = new KeyRegistry();

/**
 * Read a key's registry default, asserting the key is registered.
 * @param {string} key - the config key.
 * @returns {unknown} the keys.json `default`.
 */
export function registryDefault(key) {
  const entry = registry.entries().find((item) => item.key === key);

  expect(entry).withContext(`${key} is registered`).toBeDefined();

  return entry.default;
}

/**
 * @returns {MergeBodyResolver} a resolver that reads no config.
 */
function newMergeBodyResolver() {
  const context = { readConfig: async () => undefined };

  return new MergeBodyResolver({ context, githubClient: {} });
}

/**
 * @param {object} world - `{ configDir }`.
 * @returns {NextStepPrompt} a prompt bound to the empty config dir.
 */
function newNextStepPrompt(world) {
  return new NextStepPrompt({ env: { CLAUDE_CONFIG_DIR: world.configDir } });
}

/**
 * Build the Node default readers, one per key.
 * @param {object} world - `{ repoPath, configDir }`, read when a case runs.
 * @returns {object} `{ <key>: () => Promise<unknown> }`.
 */
export function nodeCases(world) {
  return {
    'git.safe_branch': async () => DEFAULT_SAFE_BRANCH,
    'git.merge_body_mode': async () => DEFAULT_MERGE_BODY_MODE,
    'git.omit_model_coauthor': async () => newMergeBodyResolver()._modelCoauthorOmitted(),
    'git.remove_coauthors': async () => newMergeBodyResolver()._removeCoauthorsList(),
    'next_step.auto.<skill>': async () => newNextStepPrompt(world).autoEnabled({ repoPath: world.repoPath, autoKey: 'enhance-issue' }),
    'next_step.clear.<skill>': async () => newNextStepPrompt(world).clearEnabled({ repoPath: world.repoPath, autoKey: 'enhance-issue' }),
    'auto-fix-all.ignored_check_patterns': async () =>
      new RepoConfig(createRepoContextMock({ repoPath: world.repoPath })).getIgnoredCheckPatterns(),
    'auto-fix-all.ci_timeout_minutes': async () =>
      new RepoConfig(createRepoContextMock({ repoPath: world.repoPath })).getCiTimeoutMinutes(),
    'auto-fix-all.ci_configured': async () =>
      new RepoConfig(createRepoContextMock({ repoPath: world.repoPath })).getCiConfigured(),
    'auto-fix-all.clear_context': async () => JSON.parse(BOOLEAN_KEY_DEFAULT),
    'auto-fix-all.finish_on_empty_queue': async () => JSON.parse(BOOLEAN_KEY_DEFAULT),
    'auto-fix-all.queue.blocked_policy': async () => DEFAULT_BLOCKED_POLICY,
    'monitor-issues.clear_context': async () => JSON.parse(BOOLEAN_KEY_DEFAULT),
    'plan-issues.max-retry-count': async () => DEFAULT_MAX_RETRY_COUNT,
    'plan-issues.error-sleep-time': async () => DEFAULT_ERROR_SLEEP_TIME,
    'arcanum-split-issue.spec_flow': async () => DEFAULT_SPEC_FLOW,
    'arcanum-split-issue.ask_spec_flow': async () => DEFAULT_ASK_SPEC_FLOW
  };
}
