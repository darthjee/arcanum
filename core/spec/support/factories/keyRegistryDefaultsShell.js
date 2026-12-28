import { execFile } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { REPO_ROOT } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';
import { registryDefault } from './keyRegistryDefaultsNodeCases.js';

// Shell side of the defaults drift spec (see
// keyRegistryDefaultsNodeCases.js): shell defaults are compared by running
// the helper against a temp repo with no config files and an empty
// CLAUDE_CONFIG_DIR. A fake `gh` / `curl` / `sleep` on PATH keeps every
// shell case offline and fast.

const execFileAsync = promisify(execFile);

const LIB = path.join(REPO_ROOT, 'arcanum', '_lib');
const AUTO_FIX_ALL_SCRIPTS = path.join(REPO_ROOT, 'auto-fix-all', 'scripts');
const MONITOR_ISSUES_SCRIPTS = path.join(REPO_ROOT, 'monitor-issues', 'scripts');

const FAKE_GH = `#!/usr/bin/env bash
echo "gh $*" >> "$FAKE_LOG"
case "$1 $2" in
  "pr view")
    case "$*" in
      *number*) echo 7 ;;
      *headRefOid*) echo abc123 ;;
    esac
    ;;
  "auth token") echo fake-token ;;
  "api "*)
    default_runs='{"check_runs":[{"name":"lint","status":"completed","conclusion":"failure"}]}'
    echo "\${FAKE_CHECK_RUNS:-$default_runs}"
    ;;
  *) exit 0 ;;
esac
`;
const FAKE_CURL = '#!/usr/bin/env bash\necho "curl" >> "$FAKE_LOG"\nexit 22\n';
const FAKE_SLEEP = '#!/usr/bin/env bash\necho "$1" >> "$FAKE_SLEEP_LOG"\n';
const DUMMY_SHELL_IMPL = '#!/usr/bin/env bash\necho SHELL-IMPLEMENTATION\n';

/**
 * Register the temp directory lifecycle of the defaults drift specs; call it
 * from inside a `describe`.
 * @returns {object} `{ root, repoPath, configDir }`, populated once
 *   `beforeEach` runs.
 */
export function defaultsDriftWorld() {
  const world = { root: undefined, repoPath: undefined, configDir: undefined };

  beforeEach(async () => {
    world.root = await createTempDir('arcanum-core-defaults-drift-');
    world.repoPath = path.join(world.root, 'repo');
    world.configDir = path.join(world.root, 'claude-config');

    await mkdir(world.repoPath, { recursive: true });
    await mkdir(world.configDir, { recursive: true });
  });

  afterEach(async () => {
    await removeTempDir(world.root);
  });

  return world;
}

/**
 * @param {string} stdout - a command's output.
 * @returns {string} the output without its final newline.
 */
function trimmed(stdout) {
  return stdout.replace(/\n$/, '');
}

/**
 * @param {object} world - the temp paths.
 * @param {object} content - the local state file content.
 */
async function writeLocalState(world, content) {
  const dir = path.join(world.repoPath, '.claude', 'state');

  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'arcanum-config.json'), JSON.stringify(content));
}

/**
 * Initialize the temp repo with an `origin` remote.
 * @param {object} world - the temp paths.
 */
async function setUpRepo(world) {
  await execFileAsync('git', ['init', '--quiet', '-b', 'main', world.repoPath]);
  await execFileAsync('git', ['-C', world.repoPath, 'remote', 'add', 'origin', 'https://github.com/acme/widgets.git']);
}

/**
 * @param {object} world - the temp paths.
 * @returns {Promise<string>} a directory holding the fake commands.
 */
async function fakeBinDir(world) {
  const binDir = path.join(world.root, 'bin');

  await mkdir(binDir, { recursive: true });

  for (const [name, source] of [['gh', FAKE_GH], ['curl', FAKE_CURL], ['sleep', FAKE_SLEEP]]) {
    await writeFile(path.join(binDir, name), source);
    await chmod(path.join(binDir, name), 0o755);
  }

  return binDir;
}

/**
 * @param {object} world - the temp paths.
 * @returns {Promise<object>} the isolated environment of a shell case.
 */
async function shellEnv(world) {
  const home = path.join(world.root, 'home');

  await mkdir(home, { recursive: true });

  return {
    PATH: `${await fakeBinDir(world)}${path.delimiter}${process.env.PATH}`,
    HOME: home,
    CLAUDE_CONFIG_DIR: world.configDir,
    FAKE_LOG: path.join(world.root, 'fake.log'),
    FAKE_SLEEP_LOG: path.join(world.root, 'sleep.log')
  };
}

/**
 * @param {object} world - the temp paths.
 * @param {string} script - the script path.
 * @param {string[]} args - its arguments.
 * @returns {Promise<string>} its stdout.
 */
async function runScript(world, script, args) {
  return runBash(world, 'bash "$@"', [script, ...args]);
}

/**
 * @param {object} world - the temp paths.
 * @param {string} source - the bash source.
 * @param {string[]} args - its positional arguments.
 * @returns {Promise<string>} its stdout.
 */
async function runBash(world, source, args) {
  await setUpRepo(world);

  const { stdout } = await execFileAsync('bash', ['-c', source, 'bash', ...args], {
    cwd: world.repoPath,
    env: await shellEnv(world),
    timeout: 30000
  });

  return stdout;
}

/**
 * @param {object} world - the temp paths.
 * @returns {Promise<{stdout: string, sleeps: string[]}>} the exhausted spawn's output and sleeps.
 */
async function runFailingSpawn(world) {
  const bodyFile = path.join(world.root, 'body.md');

  await writeFile(bodyFile, 'body\n');

  let stdout;

  try {
    await runScript(world, path.join(LIB, 'spawn_issue_shell.sh'), [world.repoPath, '1', 'Title', bodyFile]);
  } catch (error) {
    stdout = error.stdout;
  }

  expect(stdout).withContext('spawn_issue_shell.sh exhausts its retries').toMatch(/STATUS=failed\n$/);

  const sleeps = (await readFile(path.join(world.root, 'sleep.log'), 'utf8')).trim().split('\n');

  return { stdout, sleeps };
}

/**
 * Build the shell default readers, one per key.
 * @param {object} world - the state of `defaultsDriftWorld`.
 * @returns {object} `{ <key>: () => Promise<unknown> }`.
 */
export function shellCases(world) {
  return {
    'engine.mode': async () => {
      const dummy = path.join(world.root, 'dummy_shell_impl.sh');

      await writeFile(dummy, DUMMY_SHELL_IMPL);

      // github-issue-info is a dual command whose status is not `shell`,
      // so only engine.mode=shell runs <shell_script>.
      const stdout = await runBash(world,
        'source "$1/engine_dispatch.sh"; engine_dispatch "$2" github-issue-info "$3" -- x',
        [LIB, world.repoPath, dummy]
      );

      return stdout === 'SHELL-IMPLEMENTATION\n' ? 'shell' : `not shell: ${stdout}`;
    },
    'git.safe_branch': async () => trimmed(await runBash(world, 'source "$1/safe_branch.sh"; safe_branch_get', [LIB])),
    'git.merge_body_mode': async () => trimmed(await runBash(world, 'source "$1/merge_body.sh"; merge_body_mode', [LIB])),
    'git.omit_model_coauthor': async () =>
      JSON.parse(await runBash(world, 'source "$1/agent_email.sh"; model_coauthor_omitted', [LIB])),
    'git.remove_coauthors': async () =>
      JSON.parse(await runBash(world, 'source "$1/agent_email.sh"; remove_coauthors_list', [LIB])),
    'next_step.auto.<skill>': async () => {
      const stdout = await runScript(world, path.join(LIB, 'next_step_prompt_shell.sh'), [
        '--repo', world.repoPath, '--command', '/enhance-issue 1', '--auto-key', 'enhance-issue', '--no-prompt'
      ]);

      return stdout.includes('AUTO=true');
    },
    'next_step.clear.<skill>': async () => {
      await writeLocalState(world, { next_step: { auto: { 'enhance-issue': true } } });

      const stdout = await runScript(world, path.join(LIB, 'next_step_prompt_shell.sh'), [
        '--repo', world.repoPath, '--command', '/enhance-issue 1', '--auto-key', 'enhance-issue', '--no-prompt'
      ]);

      expect(stdout).toContain('AUTO=true');

      return stdout.includes('CLEAR=true');
    },
    'auto-fix-all.ignored_check_patterns': async () => {
      // With no pattern configured nothing is ignored, so the failed
      // check is reported: the observable behaviour of `[]`.
      const stdout = await runScript(world, path.join(AUTO_FIX_ALL_SCRIPTS, 'wait_ci_shell.sh'), [world.repoPath]);

      return stdout === 'failed\nlint\n' ? [] : `checks were ignored: ${stdout}`;
    },
    'auto-fix-all.ci_timeout_minutes': async () => {
      // With no cap configured, a run started just under the default is
      // still pending and one started just over it has timed out.
      const minutes = registryDefault('auto-fix-all.ci_timeout_minutes');
      const startedAgo = (seconds) => JSON.stringify({
        check_runs: [{
          name: 'e2e',
          status: 'in_progress',
          conclusion: null,
          started_at: new Date(Date.now() - seconds * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
        }]
      });
      const stdout = await runBash(world,
        'for runs in "$3" "$4"; do ARCANUM_WAIT_CI_DEADLINE_SECONDS=0 FAKE_CHECK_RUNS="$runs" bash "$1" "$2"; done',
        [path.join(AUTO_FIX_ALL_SCRIPTS, 'wait_ci_shell.sh'), world.repoPath,
          startedAgo(minutes * 60 - 45), startedAgo(minutes * 60 + 45)]
      );

      return stdout === 'pending\ntimeout\ne2e\n' ? minutes : `unexpected outcomes: ${stdout}`;
    },
    'auto-fix-all.clear_context': async () =>
      JSON.parse(await runScript(world, path.join(AUTO_FIX_ALL_SCRIPTS, 'config_get_shell.sh'), [world.repoPath, 'clear_context'])),
    'auto-fix-all.finish_on_empty_queue': async () => JSON.parse(
      await runScript(world, path.join(AUTO_FIX_ALL_SCRIPTS, 'config_get_shell.sh'), [world.repoPath, 'finish_on_empty_queue'])
    ),
    // monitor-issues' config scripts resolve their files under the cwd
    // (runBash runs from repoPath), with no <repo_path> argument.
    'monitor-issues.clear_context': async () =>
      JSON.parse(await runScript(world, path.join(MONITOR_ISSUES_SCRIPTS, 'config_get_shell.sh'), ['clear_context'])),
    'plan-issues.max-retry-count': async () => {
      const { stdout } = await runFailingSpawn(world);
      const attempts = [...stdout.matchAll(/\(attempt (\d+)\/(\d+)\)/g)];

      expect(attempts.length).toBe(Number(attempts.at(-1)[2]));

      return Number(attempts.at(-1)[2]);
    },
    'plan-issues.error-sleep-time': async () => {
      const { sleeps } = await runFailingSpawn(world);

      expect(new Set(sleeps).size).toBe(1);

      return Number(sleeps[0]);
    }
  };
}
