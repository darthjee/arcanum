import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { seedGithubLikeRepo } from './githubParitySetup.js';
import { createFakeGhBin } from '../utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

const SCRIPTS_DIR = path.join(REPO_ROOT, 'arcanum-create-issue', 'scripts');

export const START_SCRIPT = path.join(SCRIPTS_DIR, 'start.sh');
export const PUBLISH_SCRIPT = path.join(SCRIPTS_DIR, 'publish.sh');
export const DRAFTS_DIR = path.join('.claude', 'state', 'create-issue');

/**
 * Wires up the fixture repo, `HOME` and fake `gh` of the
 * `arcanum-create-issue` routing specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`repo`, `homeDir`, `fakeGh`),
 *   populated once `beforeEach` runs, plus `buildEnv`, `runShim` and
 *   `seedDraft`.
 */
export function arcanumCreateIssueRoutingFixture() {
  const state = {};

  /**
   * @param {object} [opts] - fake `gh` options.
   * @param {boolean} [opts.authTokenAlwaysFails] - make `gh auth token` fail.
   * @returns {Promise<object>} the env to run a shim with.
   */
  state.buildEnv = async (opts) => {
    state.fakeGh = await createFakeGhBin(opts);

    return { PATH: `${state.fakeGh.binDir}:${process.env.PATH}`, HOME: state.homeDir };
  };

  /**
   * @param {string} script - the shim's path.
   * @param {object} env - the environment.
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  state.runShim = (script, env, ...args) => runCommand([script, ...args], state.repo.repoPath, env);

  /**
   * @param {string} content - the draft's content.
   * @returns {Promise<string>} the seeded draft's absolute path.
   */
  state.seedDraft = async (content) => {
    const dir = path.join(state.repo.repoPath, DRAFTS_DIR);
    const file = path.join(dir, '20261001-120000.md');

    await mkdir(dir, { recursive: true });
    await writeFile(file, content);

    return file;
  };

  beforeEach(async () => {
    state.repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(state.repo);
    state.homeDir = await createTempDir('arcanum-core-create-issue-home-');
  });

  afterEach(async () => {
    await state.repo.cleanup();
    await removeTempDir(state.homeDir);

    if (state.fakeGh) {
      await state.fakeGh.cleanup();
      state.fakeGh = undefined;
    }
  });

  return state;
}
