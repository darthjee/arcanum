import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createGitFixtureRepo } from '../utils/gitFixtureRepo.js';
import { NATIVE_BIN, REPO_ROOT, expectParity, runCommand } from '../utils/runCommand.js';

// Shared world of the parity specs under
// `core/spec/bin/autoPlanIssueAutoNextParity/` for the
// "auto-plan-issue-auto-next" dispatched command (issue #760, originally the #715 contract spec for
// auto-plan-issue/scripts/auto_next.sh). Every case builds two identical
// worlds (a git fixture repo with a local bare origin plus an isolated
// global config dir) and runs auto-plan-issue/scripts/auto_next_shell.sh
// directly in one (NOT through the auto_next.sh engine_dispatch shim) and
// `core/bin/arcanum auto-plan-issue-auto-next` in the other, with the
// same arguments, asserting identical stdout and exit code — and
// identical stderr wherever it carries no world-specific path or git push
// output (the `Usage:` line's script name is normalized, since the shell
// prints its own `$0`).
//
// The contract (docs/agents/architecture/skill-finish.md#next-step-map):
// usage errors exit 1 with empty stdout; a HEAD other than `issue-<id>`
// answers CHAIN=no/REASON=branch without reading config; an absent/false
// `next_step.auto.auto-plan-issue` answers CHAIN=no/REASON=config. Once on
// issue-<id> the plan commit is always pushed (CHAIN=no/REASON=push when
// the push fails) and the issue is marked Ready (READY=<bool>); a true key
// answers CHAIN=yes, otherwise the run is released to the safe branch
// (RELEASED=<bool>). Mark-ready cannot reach GitHub here (the fixture's
// origin is a local bare repo, so resolving owner/repo fails in both
// twins), hence READY=false deterministically with no network. When
// `next_step.clear.auto-plan-issue` is also true (issue #796), CHAIN=yes
// is followed by CLEAR=true; CLEAR never follows CHAIN=no. stdout only
// ever carries those key=value lines.
//
// Every run isolates the global config (CLAUDE_CONFIG_DIR/HOME and git's
// global/system config) and points ARCANUM_TTY_DEVICE at a missing path:
// were the TTY ever probed, the prompt would answer FALLBACK=chat (exit 4)
// and the command would fail with exit 1, so the CHAIN=no/config and
// CHAIN=yes cases prove the TTY is never touched.

const execFileAsync = promisify(execFile);

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-plan-issue', 'scripts', 'auto_next_shell.sh');

/** The issue id every case runs for. */
export const ID = '715';

/** The issue's branch. */
export const BRANCH = `issue-${ID}`;

const AUTO_KEY = 'auto-plan-issue';

/** The stderr notice of a chain with only the auto key set. */
export const NOTICE = `auto-continuing: /loop /auto-resolve-issue ${ID} (next_step.auto.${AUTO_KEY}=true)\n`;

const GIT_IDENTITY = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 't@example.com'
};

/**
 * Replaces the script name on `Usage:` lines, which the shell takes from
 * its own `$0`.
 * @param {string} stderr - a side's stderr.
 * @returns {string} the normalized stderr.
 */
export function normalizeUsage(stderr) {
  return stderr.replace(/^Usage: \S+ /gm, 'Usage: <script> ');
}

/**
 * One isolated world: a git fixture repo with a local bare origin, an
 * isolated global config dir and the env every run uses.
 */
class World {
  /**
   * @returns {Promise<World>} the world, ready to use.
   */
  static async create() {
    const world = new World();

    world.fixture = await createGitFixtureRepo();
    world.repo = world.fixture.repoPath;
    world.configDir = path.join(path.dirname(world.repo), 'global-config');
    await mkdir(world.configDir, { recursive: true });
    world.env = {
      ...process.env,
      ...GIT_IDENTITY,
      CLAUDE_CONFIG_DIR: world.configDir,
      HOME: world.configDir,
      XDG_CONFIG_HOME: world.configDir,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      ARCANUM_TTY_DEVICE: path.join(world.configDir, 'missing-tty')
    };
    await world.git(['config', 'commit.gpgsign', 'false']);

    return world;
  }

  /**
   * Run a git command in the world's repo.
   * @param {string[]} args - the git arguments.
   * @param {string} [cwd] - where to run it (defaults to the repo).
   * @returns {Promise<string>} the trimmed stdout.
   */
  async git(args, cwd = this.repo) {
    const { stdout } = await execFileAsync('git', args, { cwd, env: this.env });

    return stdout.trim();
  }

  /**
   * Write `next_step.auto.auto-plan-issue` to the repo config tier.
   * @param {boolean} value - the value to store.
   * @returns {Promise<void>} resolves once written.
   */
  async writeAutoKey(value) {
    await this.writeNextStep({ auto: { [AUTO_KEY]: value } });
  }

  /**
   * Write `next_step.auto.auto-plan-issue` and
   * `next_step.clear.auto-plan-issue` to the repo config tier.
   * @param {boolean} auto - the auto key's value.
   * @param {boolean} clear - the clear key's value.
   * @returns {Promise<void>} resolves once written.
   */
  async writeAutoAndClearKeys(auto, clear) {
    await this.writeNextStep({ auto: { [AUTO_KEY]: auto }, clear: { [AUTO_KEY]: clear } });
  }

  /**
   * Write the `next_step` section of the repo config tier.
   * @param {object} nextStep - the section's content.
   * @returns {Promise<void>} resolves once written.
   */
  async writeNextStep(nextStep) {
    const file = path.join(this.repo, '.claude', 'configuration', 'arcanum-repo-config.json');

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify({ next_step: nextStep })}\n`);
  }

  /**
   * Check out `issue-<id>` tracking `origin`, then add an unpushed plan
   * commit on top of it.
   * @returns {Promise<string>} the plan commit's sha.
   */
  async preparePlanCommit() {
    await this.git(['checkout', '--quiet', '-b', BRANCH]);
    await this.git(['push', '--quiet', '-u', 'origin', BRANCH]);
    await mkdir(path.join(this.repo, 'docs'), { recursive: true });
    await writeFile(path.join(this.repo, 'docs', 'plan.md'), '# plan\n');
    await this.git(['add', 'docs/plan.md']);
    await this.git(['commit', '--quiet', '-m', 'docs(plan): add plan']);

    return this.git(['rev-parse', 'HEAD']);
  }

  /**
   * @returns {Promise<string>} the remote's `issue-<id>` sha.
   */
  remoteSha() {
    return this.git(['rev-parse', `refs/heads/${BRANCH}`], this.fixture.remotePath);
  }

  /**
   * @param {string[]} command - `[file, ...args]` to run from the config
   *   dir (a cwd outside the repo).
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  run(command) {
    return runCommand(command, this.configDir, this.env);
  }
}

/**
 * Registers the `beforeEach`/`afterEach` hooks building a fresh shell
 * and native world for each example of the enclosing `describe`.
 * @returns {object} a mutable state object — `{ shell, native }`
 *   (populated once `beforeEach` runs) plus the `inBoth` and `runBoth`
 *   helpers over them.
 */
export function autoPlanIssueAutoNextWorld() {
  const state = { shell: undefined, native: undefined };

  beforeEach(async () => {
    state.shell = await World.create();
    state.native = await World.create();
  });

  afterEach(async () => {
    await state.shell.fixture.cleanup();
    await state.native.fixture.cleanup();
  });

  /**
   * Run `setup` in both worlds.
   * @param {(world: World) => Promise<(string|void)>} setup - the per-world setup.
   * @returns {Promise<Array<(string|void)>>} the shell and native worlds' results.
   */
  state.inBoth = (setup) => Promise.all([setup(state.shell), setup(state.native)]);

  /**
   * Run both sides, each in its own world, and assert stdout/exit-code
   * parity.
   * @param {(world: World) => string[]} buildArgs - the arguments for a
   *   world.
   * @param {object} [options] - behavior.
   * @param {boolean} [options.sameStderr] - also assert identical
   *   (usage-normalized) stderr.
   * @returns {Promise<{shell: object, native: object}>} both results.
   */
  state.runBoth = async (buildArgs, { sameStderr = true } = {}) => {
    const shell = await state.shell.run([SHELL_SCRIPT, ...buildArgs(state.shell)]);
    const native = await state.native.run([
      process.execPath, NATIVE_BIN, 'auto-plan-issue-auto-next', ...buildArgs(state.native)
    ]);

    expectParity(shell, native);

    if (sameStderr) {
      expect(normalizeUsage(native.stderr)).toEqual(normalizeUsage(shell.stderr));
    }

    return { shell, native };
  };

  return state;
}
