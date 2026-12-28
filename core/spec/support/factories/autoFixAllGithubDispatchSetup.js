import path from 'node:path';
import { seedGithubLikeRepo } from './githubParitySetup.js';
import { createFakeGhBin } from '../utils/fakeGhBin.js';
import { REPO_ROOT } from '../utils/runCommand.js';

// Shared setup of the auto-fix-all github.sh routing specs
// (spec/bin/autoFixAllGithubParity/engine_dispatch_*_spec.js).

export const SHIM_SCRIPT = path.join(REPO_ROOT, 'auto-fix-all', 'scripts', 'github.sh');
export const NATIVE_TOKEN_FAILURE = 'could not obtain GitHub token via gh auth token';

/**
 * Builds a github.com-shaped fixture repo's pr-state invocation, with a
 * fake `gh` whose `auth token` always fails, on `PATH`.
 * @param {{repoPath: string}} repo - the fixture repo.
 * @param {object} [extraEnv] - additional environment overrides.
 * @returns {Promise<{args: string[], env: object, cleanup: () => Promise<void>}>}
 *   the shim arguments, environment, and fake-`gh` teardown.
 */
export async function preparePrState(repo, extraEnv = {}) {
  const fakeGh = await createFakeGhBin({ authTokenAlwaysFails: true });

  await seedGithubLikeRepo(repo);

  const env = {
    ...process.env,
    ...extraEnv,
    PATH: `${fakeGh.binDir}:${process.env.PATH}`,
    FAKE_GH_PR_NUMBER: '42',
    FAKE_GH_PR_STATE: 'MERGED'
  };

  return { args: ['pr-state', repo.repoPath], env, cleanup: fakeGh.cleanup };
}
