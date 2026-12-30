import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import NamespacedBooleanKeyConfig from '../../../lib/utils/config/NamespacedBooleanKeyConfig.js';
import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';
import GlobalConfigWriter from '../../../../shared/lib/config/GlobalConfigWriter.js';
import KeyRegistry from '../../../../shared/lib/config/KeyRegistry.js';
import Lock from '../../../../shared/lib/file/Lock.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

/**
 * @param {string} file - the file to write, creating its directory.
 * @param {object} content - written as JSON.
 */
async function writeJson(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(content));
}

/**
 * @param {string} file - the file to read.
 * @returns {Promise<object>} the parsed JSON.
 */
async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

/**
 * Register the temp repo lifecycle of the `NamespacedBooleanKeyConfig` specs;
 * call it from inside a `describe`.
 * @returns {object} `{ dir, repoFile, stateFile, legacyFile, home, globalFile,
 *   sharedFile, lock, stubRegistry, config }` (populated once `beforeEach`
 *   runs) plus `writeJson`, `readJson`, `newConfig(env)`, which builds a
 *   config whose global files are located by `env`, and
 *   `newHomelessConfig`, which builds one with no global location.
 */
export function namespacedBooleanKeyConfigFixture() {
  const world = { writeJson, readJson };

  world.newConfig = (env) => new NamespacedBooleanKeyConfig({
    namespace: 'ns',
    lock: world.lock,
    registry: world.stubRegistry,
    configChain: new ConfigChain({ env, registry: world.stubRegistry }),
    globalWriter: new GlobalConfigWriter({ env, lock: world.lock })
  });

  world.newHomelessConfig = () => world.newConfig({});

  beforeEach(async () => {
    world.dir = await createTempDir();
    world.repoFile = path.join(world.dir, '.claude', 'configuration', 'arcanum-repo-config.json');
    world.stateFile = path.join(world.dir, '.claude', 'state', 'arcanum-config.json');
    world.legacyFile = path.join(world.dir, '.claude', 'configuration', 'legacy.json');
    world.home = path.join(world.dir, 'home');
    world.globalFile = path.join(world.home, '.claude', 'arcanum-config.json');
    world.lock = new Lock({ sleepMs: 5 });
    world.stubRegistry = new KeyRegistry({
      format_version: 1,
      keys: [
        { key: 'ns.personal', type: 'boolean', tiers: ['local'] },
        { key: 'ns.team', type: 'boolean', tiers: ['repo'] },
        { key: 'ns.everywhere', type: 'boolean', tiers: ['local', 'repo', 'global'], default_tier: 'global' }
      ]
    });
    world.sharedFile = path.join(world.home, '.arcanum', 'config.json');
    world.config = world.newConfig({ HOME: world.home });
  });

  afterEach(async () => {
    await removeTempDir(world.dir);
  });

  return world;
}
