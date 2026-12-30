import { execFile } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import ConfigChain from '../../../shared/lib/config/ConfigChain.js';
import KeyRegistry from '../../../shared/lib/config/KeyRegistry.js';
import { REPO_ROOT } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

// Shell-vs-JavaScript parity of the config chain over its four files
// (local, repo, harness global, shared global; issue #1121):
// config_chain_read and ConfigChain#read must resolve the same value
// from the same files. HOME is always a temp dir, so the developer's
// real ~/.arcanum is never read.

const execFileAsync = promisify(execFile);
const CONFIG_CHAIN_LIB = path.join(REPO_ROOT, 'arcanum', '_lib', 'config_chain.sh');

const REGISTRY_KEYS = {
  format_version: 1,
  keys: [{ key: 'ns.no_global', tiers: ['local', 'repo'] }]
};

/** The four files, in precedence order. */
const FILES = ['local', 'repo', 'harness', 'shared'];

describe('config chain shell/JavaScript parity over the four files', () => {
  let repoPath;
  let homeDir;
  let paths;
  let registryFile;

  beforeEach(async () => {
    repoPath = await createTempDir();
    homeDir = await createTempDir('arcanum-core-spec-home-');
    registryFile = path.join(homeDir, 'keys.json');
    paths = {
      local: path.join(repoPath, '.claude', 'state', 'arcanum-config.json'),
      repo: path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'),
      harness: path.join(homeDir, '.claude', 'arcanum-config.json'),
      shared: path.join(homeDir, '.arcanum', 'config.json')
    };
    await writeFile(registryFile, JSON.stringify(REGISTRY_KEYS));
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
    await removeTempDir(homeDir);
  });

  /**
   * @param {object} contents - per file, the `ns` namespace's content or
   *   a raw string written as is; an absent file is not created.
   * @returns {Promise<void>} resolves once written.
   */
  async function seed(contents) {
    for (const [name, content] of Object.entries(contents)) {
      await mkdir(path.dirname(paths[name]), { recursive: true });
      await writeFile(paths[name], typeof content === 'string' ? content : JSON.stringify({ ns: content }));
    }
  }

  /**
   * @returns {object} an environment whose global files live under
   *   `homeDir`.
   */
  function homeEnv() {
    const env = { ...process.env, HOME: homeDir, KEY_REGISTRY_FILE: registryFile };

    delete env.CLAUDE_CONFIG_DIR;
    delete env.ARCANUM_STRICT_CONFIG_KEYS;

    return env;
  }

  /**
   * Reads `keys` through both implementations and checks they agree.
   * @param {string[]} keys - the keys under `ns`.
   * @param {object} [env] - the environment of both reads.
   * @returns {Promise<unknown>} the value both resolved.
   */
  async function read(keys, env = homeEnv()) {
    const { stdout } = await execFileAsync('bash', [
      '-c',
      'cd "$1" && source "$2" && shift 2 && config_chain_read "$PWD" ns "$@"',
      'global-files-parity-spec', repoPath, CONFIG_CHAIN_LIB, ...keys
    ], { env });
    const shell = stdout === '' ? undefined : JSON.parse(stdout);
    const registry = new KeyRegistry(REGISTRY_KEYS);
    const native = await new ConfigChain({ env, registry }).read(repoPath, 'ns', ...keys);

    expect(native).toEqual(shell);

    return native;
  }

  for (let mask = 0; mask < 2 ** FILES.length; mask += 1) {
    const present = FILES.filter((_, index) => mask & (1 << index));

    it(`agrees with the key defined in: ${present.join(', ') || 'no file'}`, async () => {
      await seed(Object.fromEntries(present.map((name) => [name, { key: name }])));

      expect(await read(['key'])).toEqual(present[0]);
    });
  }

  [false, 0, '', [], {}].forEach((value) => {
    it(`lets a harness ${JSON.stringify(value)} stop the fallback`, async () => {
      await seed({ harness: { key: value }, shared: { key: 'shared' } });

      expect(await read(['key'])).toEqual(value);
    });
  });

  it('falls through a harness null to the shared file', async () => {
    await seed({ harness: { key: null }, shared: { key: 'shared' } });

    expect(await read(['key'])).toEqual('shared');
  });

  it('never merges arrays or objects across the global files', async () => {
    await seed({ harness: { list: ['a'], map: { a: 1 } }, shared: { list: ['b'], map: { b: 2 } } });

    expect(await read(['list'])).toEqual(['a']);
    expect(await read(['map'])).toEqual({ a: 1 });
    expect(await read(['map.b'])).toEqual(2);
  });

  it('tries every key in the harness file before the shared one', async () => {
    await seed({ harness: { second: 'harness' }, shared: { first: 'shared' } });

    expect(await read(['first', 'second'])).toEqual('harness');
  });

  FILES.slice(2).forEach((broken) => {
    it(`ignores a malformed ${broken} file and reads the other one`, async () => {
      const other = broken === 'harness' ? 'shared' : 'harness';

      await seed({ [broken]: '{ broken', [other]: { key: other } });

      expect(await read(['key'])).toEqual(other);
    });
  });

  it('applies the global tier filter to the shared file', async () => {
    await seed({ shared: { no_global: 'shared' } });

    expect(await read(['no_global'])).toEqual(undefined);
  });

  it('skips the shared file when HOME is unset', async () => {
    await seed({ shared: { key: 'shared' } });

    const env = homeEnv();

    delete env.HOME;
    env.CLAUDE_CONFIG_DIR = path.join(homeDir, '.claude');

    expect(await read(['key'], env)).toEqual(undefined);

    await seed({ harness: { key: 'harness' } });

    expect(await read(['key'], env)).toEqual('harness');
  });

  it('creates nothing while reading', async () => {
    expect(await read(['key'])).toEqual(undefined);
    expect(await readdir(homeDir)).toEqual(['keys.json']);
  });
});
