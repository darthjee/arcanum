import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecFlowPrompt from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js';
import SplitManifest from '../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import FakeTty from '../dummies/FakeTty.js';
import { isolateGlobalConfig } from '../utils/isolatedGlobalConfig.js';
import { commandResult } from './specDrivenWorld.js';
import { splitIssueCommandFixture } from './splitIssueCommandFixture.js';

export const ISSUE_ID = '999';

/**
 * Wires up the temp repo, the isolated global config and the `stderr` spy for
 * the `ArcanumSplitIssueSpecFlowPrompt` specs, removing any global config an
 * example wrote.
 * @returns {object} a mutable state object — `{ repoPath, stderr }`, populated
 *   once `beforeEach` runs — with `isolatedEnv` and the helpers `writeConfig`,
 *   `call`, `manifest` and `stderrText`.
 */
export function splitIssueSpecFlowPromptSetup() {
  const state = splitIssueCommandFixture();
  const isolatedEnv = isolateGlobalConfig();

  state.isolatedEnv = isolatedEnv;

  beforeEach(() => {
    state.stderr = jasmine.createSpyObj('stderr', ['write']);
  });

  afterEach(async () => {
    await rm(path.join(isolatedEnv().CLAUDE_CONFIG_DIR, 'arcanum-config.json'), { force: true });
  });

  /**
   * Writes a section of `arcanum-split-issue` config at one tier.
   * @param {('local'|'repo'|'global')} tier - the tier.
   * @param {object} section - the `arcanum-split-issue` section.
   * @returns {Promise<void>} resolves once written.
   */
  state.writeConfig = async (tier, section) => {
    const env = isolatedEnv();
    const file = {
      local: path.join(state.repoPath, '.claude', 'state', 'arcanum-config.json'),
      repo: path.join(state.repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'),
      global: path.join(env.CLAUDE_CONFIG_DIR, 'arcanum-config.json')
    }[tier];

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ 'arcanum-split-issue': section }));
  };

  /**
   * Runs the command.
   * @param {object} [setup] - the run.
   * @param {string[]} [setup.answers] - the scripted TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} [setup.args] - the flags after the repo path.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the result.
   */
  state.call = async ({ answers = [], available = true, args = ['--issue', ISSUE_ID] } = {}) => {
    const tty = new FakeTty({ available, answers });
    const command = new ArcanumSplitIssueSpecFlowPrompt(
      { repoPath: state.repoPath },
      { env: { ...isolatedEnv(), ARCANUM_TTY_DEVICE: '/dev/fake' }, stderr: state.stderr, ttyFactory: () => tty }
    );

    return { ...await commandResult(() => command.run(...args)), tty };
  };

  /**
   * @returns {Promise<(object|null)>} the recorded manifest.
   */
  state.manifest = () => new SplitManifest(state.repoPath, ISSUE_ID).read();

  /**
   * @returns {string} everything written to stderr.
   */
  state.stderrText = () => state.stderr.write.calls.allArgs().map(([text]) => text).join('');

  return state;
}
