import RepoContext from '../../../lib/context/RepoContext.js';
import GithubIssueService from '../../../lib/services/GithubIssueService.js';
import DispatchFailure from '../../../lib/utils/errors/DispatchFailure.js';
import { createFakeGithubWorld } from './fakeGithubWorld.js';

/**
 * A fake GitHub world and a `RepoContext` wired to it, for the split
 * commands' specs.
 * @param {string} repoPath - the temp repo's path.
 * @param {object} [worldOptions] - options for `createFakeGithubWorld`.
 * @returns {{world: object, context: RepoContext}} the world and context.
 */
export function buildSpecDrivenWorld(repoPath, worldOptions) {
  const world = createFakeGithubWorld(worldOptions);
  const origin = {
    resolve: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum' }),
    resolveWithRef: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum', repoRef: 'darthjee/arcanum' })
  };
  const githubToken = { get: async () => 'fake-token' };
  const context = new RepoContext({
    repoPath,
    origin,
    githubToken,
    configChain: { read: async () => undefined },
    repoPathValidator: { validate: async () => {} },
    githubIssueService: new GithubIssueService({ origin, githubToken, fetchFn: world.fetchFn })
  });

  return { world, context };
}

/**
 * Runs a command, normalizing a `DispatchFailure` into a result.
 * @param {() => Promise<string>} action - runs the command.
 * @returns {Promise<{stdout: string, code: number}>} the result.
 */
export async function commandResult(action) {
  try {
    return { stdout: await action(), code: 0 };
  } catch (error) {
    if (error instanceof DispatchFailure) {
      return { stdout: error.stdout, code: error.exitCode };
    }

    throw error;
  }
}
