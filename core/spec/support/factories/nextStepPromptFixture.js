import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import NextStepPrompt from '../../../lib/commands/shared/NextStepPrompt.js';
import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';
import FakeTty from '../dummies/FakeTty.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

export const USAGE = 'Usage: next_step_prompt.sh --repo <repo_path> --command "<command>" [--command "<command>"]... ' +
  '[--auto-key <skill>] [--no-prompt]\n';

/**
 * Wires up the temp repo, global config dir and fake collaborators of the
 * `NextStepPrompt` specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`repoPath`, `globalDir`, `env`,
 *   `tty`, `devices`, `stderr`), populated once `beforeEach` runs and
 *   replaceable by the specs, plus `newCommand`, `writeRepoConfig` and
 *   `evaluate`.
 */
export function nextStepPromptFixture() {
  const state = {};

  /**
   * A command wired to the current state.
   * @returns {NextStepPrompt} the command.
   */
  state.newCommand = () => new NextStepPrompt({
    env: state.env,
    configChain: new ConfigChain({ env: state.env }),
    ttyFactory: (device) => {
      state.devices.push(device);
      return state.tty;
    },
    stderr: state.stderr
  });

  /**
   * Write the temp repo's repo config tier.
   * @param {object} content - the JSON content.
   * @returns {Promise<void>} resolves once written.
   */
  state.writeRepoConfig = async (content) => {
    const dir = path.join(state.repoPath, '.claude', 'configuration');

    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'arcanum-repo-config.json'), JSON.stringify(content));
  };

  /**
   * Evaluate the arguments on a fresh command.
   * @param {...string} args - the CLI arguments.
   * @returns {Promise<object>} the outcome.
   */
  state.evaluate = (...args) => state.newCommand().evaluate(args);

  beforeEach(async () => {
    state.repoPath = await createTempDir();
    state.globalDir = await createTempDir();
    state.env = { CLAUDE_CONFIG_DIR: state.globalDir };
    state.tty = new FakeTty();
    state.devices = [];
    state.stderr = { output: '', write(chunk) { this.output += chunk; return true; } };
  });

  afterEach(async () => {
    await removeTempDir(state.repoPath);
    await removeTempDir(state.globalDir);
  });

  return state;
}
