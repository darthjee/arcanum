import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NATIVE_BIN, REPO_ROOT, expectParity, runCommand } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

/**
 * Shared setup of the parity specs for the "next-step-prompt" dispatched
 * command (issue #760, originally the #681/#714 contract spec for
 * arcanum/_lib/next_step_prompt.sh). Every case runs
 * arcanum/_lib/next_step_prompt_shell.sh directly (NOT through the
 * next_step_prompt.sh engine_dispatch shim, so the specs aren't circular) and
 * `core/bin/arcanum next-step-prompt` with the same flags, env and cwd,
 * asserting identical stdout, stderr and exit code (the `Usage:` line's
 * script name is normalized, since the shell prints its own `$0`), then the
 * specs pin the contract on the shell result.
 *
 * The contract (docs/agents/architecture/skill-finish.md): when the TTY
 * device cannot be opened the command prints `FALLBACK=chat` plus one
 * `COMMAND=` line per `--command` and exits 4, while usage errors exit 1
 * with empty stdout — even with no TTY, since argument validation runs
 * before the TTY probe. The test-only `ARCANUM_TTY_DEVICE` override points
 * the TTY at a path that doesn't exist to simulate "no TTY". The
 * interactive TTY paths (CHOICE=yes/no/chat) are out of scope.
 *
 * The #714 auto-next flags: `--auto-key <skill>` skips the offer
 * (CHOICE=yes + AUTO=true, exit 0, notice on stderr) only when
 * `next_step.auto.<skill>` resolves to JSON `true` through the local ->
 * repo -> global config chain, and `--no-prompt` answers CHOICE=no without
 * probing the TTY. Every run points CLAUDE_CONFIG_DIR/HOME at a temp folder
 * so the real user's global config never leaks in, and runs from a cwd
 * outside the temp repo so the local/repo tiers are proven to resolve from
 * `--repo`, not the cwd.
 */

const SHELL_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'next_step_prompt_shell.sh');

/**
 * Replaces the script name on `Usage:` lines, which the shell takes from
 * its own `$0`.
 * @param {string} stderr - a side's stderr.
 * @returns {string} the normalized stderr.
 */
function normalizeUsage(stderr) {
  return stderr.replace(/^Usage: \S+ /gm, 'Usage: <script> ');
}

/**
 * Run next-step-prompt on both engines with a non-existent TTY device and
 * an isolated config environment, assert shell/native parity (stdout,
 * normalized stderr and exit code), and return the shell side's result.
 * @param {string[]} args - the CLI arguments to pass to the command.
 * @param {string} ttyDevice - the `ARCANUM_TTY_DEVICE` value to use.
 * @param {object} [options] - extra run options.
 * @param {string} [options.cwd] - the working directory to run from.
 * @param {string} [options.configDir] - the `CLAUDE_CONFIG_DIR`/`HOME` value
 *   to use, so the real user's global config never leaks into the run.
 * @returns {Promise<{stdout: string, stderr: string, code: number}>} the shell side's result.
 */
export async function runPrompt(args, ttyDevice, { cwd, configDir } = {}) {
  const isolatedDir = configDir ?? path.join(path.dirname(ttyDevice), 'global-config');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: isolatedDir, HOME: isolatedDir, ARCANUM_TTY_DEVICE: ttyDevice };
  const shell = await runCommand([SHELL_SCRIPT, ...args], cwd, env);
  const native = await runCommand([process.execPath, NATIVE_BIN, 'next-step-prompt', ...args], cwd, env);

  expectParity(shell, native);
  expect(normalizeUsage(native.stderr)).toEqual(normalizeUsage(shell.stderr));

  return shell;
}

/**
 * Write a JSON config file, creating its parent folders as needed.
 * @param {string} file - the absolute file path.
 * @param {object} content - the JSON content to write.
 * @returns {Promise<void>} resolves once written.
 */
async function writeJson(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(content)}\n`);
}

/**
 * Build the `{"next_step": {"auto": {<skill>: <value>}}}` config shape.
 * @param {string} skill - the skill name.
 * @param {boolean|string|null} value - the value to store under `next_step.auto.<skill>`.
 * @returns {object} the config object.
 */
export function autoConfig(skill, value) {
  return { next_step: { auto: { [skill]: value } } };
}

/**
 * Write the local state tier (`<repo>/.claude/state/arcanum-config.json`).
 * @param {string} repo - the temp repo path.
 * @param {object} content - the JSON content.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeLocalConfig(repo, content) {
  await writeJson(path.join(repo, '.claude', 'state', 'arcanum-config.json'), content);
}

/**
 * Write the repo config tier
 * (`<repo>/.claude/configuration/arcanum-repo-config.json`).
 * @param {string} repo - the temp repo path.
 * @param {object} content - the JSON content.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeRepoConfig(repo, content) {
  await writeJson(
    path.join(repo, '.claude', 'configuration', 'arcanum-repo-config.json'),
    content
  );
}

/**
 * Write the global config tier (`<configDir>/arcanum-config.json`).
 * @param {string} configDir - the temp `CLAUDE_CONFIG_DIR`.
 * @param {object} content - the JSON content.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeGlobalConfig(configDir, content) {
  await writeJson(path.join(configDir, 'arcanum-config.json'), content);
}

/**
 * Wires up the temp repo, isolated config dir and missing TTY device shared
 * by the auto-next and clear-key specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`tempDir`, `repo`, `configDir`,
 *   `ttyDevice`), populated once `beforeEach` runs.
 */
export function nextStepPromptRepoSetup() {
  const state = {};

  beforeEach(async () => {
    state.tempDir = await createTempDir();
    state.repo = path.join(state.tempDir, 'repo');
    state.configDir = path.join(state.tempDir, 'global-config');
    state.ttyDevice = path.join(state.tempDir, 'missing-tty');
    await mkdir(state.repo, { recursive: true });
    await mkdir(state.configDir, { recursive: true });
  });

  afterEach(async () => {
    await removeTempDir(state.tempDir);
  });

  return state;
}
