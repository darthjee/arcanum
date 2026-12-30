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

    it('leaves the file of a global default-tier key to the global writer', () => {
      expect(world.config._newFileForKey(world.dir, 'everywhere')).toBeNull();
    });

    it('routes a key missing from keys.json to the repo config', () => {
      expect(world.config._newFileForKey(world.dir, 'shared')).toEqual(world.repoFile);
      expect(world.config._lockFile(world.dir, 'shared')).toEqual(`${world.repoFile}.lock`);
    });

    it('routes to the bundled keys.json default tiers when no registry is given', () => {
      const bundled = new NamespacedBooleanKeyConfig({ namespace: 'auto-fix-all', lock: world.lock });

      expect(bundled._newFileForKey(world.dir, 'clear_context')).toEqual(world.stateFile);
      expect(bundled._newFileForKey(world.dir, 'not_a_registered_key')).toEqual(world.repoFile);
    });
  });
});
