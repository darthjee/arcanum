import path from 'node:path';
import BooleanKeyConfig from '../../../../../lib/utils/config/BooleanKeyConfig.js';
import NamespacedBooleanKeyConfig from '../../../../../lib/utils/config/NamespacedBooleanKeyConfig.js';
import { namespacedBooleanKeyConfigFixture } from '../../../../support/factories/namespacedBooleanKeyConfigFixture.js';

describe('NamespacedBooleanKeyConfig', () => {
  const world = namespacedBooleanKeyConfigFixture();

  it('is a BooleanKeyConfig', () => {
    expect(world.config).toBeInstanceOf(BooleanKeyConfig);
  });

  describe('file routing', () => {
    it('routes a local default-tier key to the local state file', () => {
      expect(world.config._newFileForKey(world.dir, 'personal')).toEqual(world.stateFile);
      expect(world.config._lockFile(world.dir, 'personal')).toEqual(`${world.stateFile}.lock`);
    });

    it('routes a repo default-tier key to the repo config', () => {
      expect(world.config._newFileForKey(world.dir, 'team')).toEqual(world.repoFile);
      expect(world.config._lockFile(world.dir, 'team')).toEqual(`${world.repoFile}.lock`);
    });

    it('routes a global default-tier key to the global config', () => {
      expect(world.config._newFileForKey(world.dir, 'everywhere')).toEqual(world.globalFile);
      expect(world.config._lockFile(world.dir, 'everywhere')).toEqual(`${world.globalFile}.lock`);
    });

    it('routes a key missing from keys.json to the repo config', () => {
      expect(world.config._newFileForKey(world.dir, 'shared')).toEqual(world.repoFile);
      expect(world.config._lockFile(world.dir, 'shared')).toEqual(`${world.repoFile}.lock`);
    });

    it('reads the shared global file as a fallback but writes the harness one', async () => {
      const sharedFile = path.join(world.home, '.arcanum', 'config.json');

      await world.writeJson(sharedFile, { ns: { everywhere: true } });

      expect(await world.config._readValue(world.dir, 'everywhere')).toEqual('true');

      await world.config._write(world.dir, 'everywhere', false);

      expect(await world.readJson(world.globalFile)).toEqual({ ns: { everywhere: false } });
      expect(await world.readJson(sharedFile)).toEqual({ ns: { everywhere: true } });
      expect(await world.config._readValue(world.dir, 'everywhere')).toEqual('false');
    });

    it('resolves no file nor lock for a global key with no global location', () => {
      const homeless = world.newHomelessConfig();

      expect(homeless._newFileForKey(world.dir, 'everywhere')).toBeNull();
      expect(homeless._lockFile(world.dir, 'everywhere')).toBeNull();
    });

    it('routes to the bundled keys.json default tiers when no registry is given', () => {
      const bundled = new NamespacedBooleanKeyConfig({ namespace: 'auto-fix-all', lock: world.lock });

      expect(bundled._newFileForKey(world.dir, 'clear_context')).toEqual(world.stateFile);
      expect(bundled._newFileForKey(world.dir, 'not_a_registered_key')).toEqual(world.repoFile);
    });
  });
});
