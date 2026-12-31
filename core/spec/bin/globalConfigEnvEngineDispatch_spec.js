import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const CONFIG_SHIM = path.join(REPO_ROOT, 'auto-fix-all', 'scripts', 'config.sh');
const KEY = 'clear_context';

// The global config tier under engine.mode=native (issue #1149), via the
// real auto-fix-all config.sh shim, which allowlists no env var: the
// native run's `env -i` must still carry HOME and CLAUDE_CONFIG_DIR, both
// pointed at temp dirs here. The invocation log, which only
// core/bin/arcanum writes, proves the native side answered.
describe('global config env through native engine_dispatch', () => {
  let repo;
  let repoPath;
  let homeDir;
  let configDir;
  let logFile;

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    repoPath = await realpath(repo.repoPath);
    homeDir = await createTempDir('arcanum-core-global-env-home-');
    configDir = await createTempDir('arcanum-core-global-env-claude-');

    const logDir = path.join(repoPath, '.claude', 'state', 'log');

    logFile = path.join(logDir, `arcanum-${path.basename(repoPath)}-log.txt`);
    await mkdir(logDir, { recursive: true });
    await writeFile(
      path.join(repoPath, '.claude', 'state', 'arcanum-config.json'),
      JSON.stringify({ engine: { mode: 'native', log: { location: logDir } } })
    );
  });

  afterEach(async () => {
    await repo.cleanup();
    await removeTempDir(homeDir);
    await removeTempDir(configDir);
  });

  /**
   * Writes a global config file enabling the key under test.
   * @param {...string} segments - the file's path segments.
   * @returns {Promise<void>} resolves once written.
   */
  async function seedGlobalFile(...segments) {
    const file = path.join(...segments);

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ 'auto-fix-all': { [KEY]: true } }));
  }

  /**
   * Runs `config.sh get` and expects the native side to print `value`.
   * @param {string} value - the expected value.
   * @returns {Promise<void>} resolves once asserted.
   */
  async function expectNativeValue(value) {
    const env = { PATH: process.env.PATH, HOME: homeDir, CLAUDE_CONFIG_DIR: configDir };
    const result = await runCommand(['bash', CONFIG_SHIM, 'get', repoPath, KEY], repoPath, env);

    expect(result).toEqual({ stdout: `${value}\n`, stderr: '', code: 0 });
    expect(await readFile(logFile, 'utf8')).toContain('command auto-fix-all-config-get invoked at ');
  }

  it('honours a key set only in $CLAUDE_CONFIG_DIR/arcanum-config.json', async () => {
    await seedGlobalFile(configDir, 'arcanum-config.json');

    await expectNativeValue('true');
  });

  it('honours a key set only in $HOME/.arcanum/config.json', async () => {
    await seedGlobalFile(homeDir, '.arcanum', 'config.json');

    await expectNativeValue('true');
  });

  it('applies the default when neither global file sets the key', async () => {
    await expectNativeValue('false');
  });
});
