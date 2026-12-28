import path from 'node:path';
import { describeKeyRegistry, expectDefaultTier } from '../../support/factories/keyRegistryShell.js';

// Unit specs for `key_registry_default_tier` in arcanum/_lib/key_registry.sh
// (issues #903, #905), the shell mirror of KeyRegistry#defaultTier.

describeKeyRegistry('key_registry_default_tier', ({ files, writeRegistry, writeKeys }) => {
  describe('with the default-tier rule', () => {
    beforeEach(async () => {
      await writeKeys([
        { key: 'a.explicit', tiers: ['local', 'repo', 'global'], default_tier: 'global' },
        { key: 'a.only', tiers: ['repo'] },
        { key: 'a.with_local', tiers: ['global', 'repo', 'local'] },
        { key: 'a.first', tiers: ['global', 'repo'] },
        { key: 'a.none', tiers: [] },
        { key: 'a.<x>.c', tiers: ['repo', 'global'] }
      ]);
    });

    it('prints default_tier, else the only tier, else local, else the first tier', async () => {
      await expectDefaultTier(files.registryFile, [
        ['a.explicit', 'global'],
        ['a.only', 'repo'],
        ['a.with_local', 'local'],
        ['a.first', 'global'],
        ['a.anything.c', 'repo']
      ]);
    });

    it('prints nothing for an entry without tiers', async () => {
      await expectDefaultTier(files.registryFile, [['a.none', '']]);
    });
  });

  describe('with both an exact and a wildcard entry matching', () => {
    beforeEach(async () => {
      await writeKeys([
        { key: 'a.<x>', tiers: ['global'] },
        { key: 'a.b', tiers: ['repo'] }
      ]);
    });

    it('uses the exact entry', async () => {
      await expectDefaultTier(files.registryFile, [
        ['a.b', 'repo'],
        ['a.other', 'global']
      ]);
    });
  });

  describe('with unknown or malformed keys', () => {
    beforeEach(async () => {
      await writeKeys([{ key: 'a.b.c', tiers: ['local'] }]);
    });

    it('prints nothing', async () => {
      await expectDefaultTier(files.registryFile, [
        ['no.such.key', ''],
        ['a.b', ''],
        ['a..b', ''],
        ['a.b c', ''],
        ['', '']
      ]);
    });
  });

  describe('with registry problems', () => {
    const cases = [['a.b', ''], ['a.<x>', '']];

    it('prints nothing when the registry file is missing', async () => {
      await expectDefaultTier(path.join(files.tempDir, 'missing.json'), cases);
    });

    it('prints nothing when the registry is not valid JSON', async () => {
      await writeRegistry('{ not json');

      await expectDefaultTier(files.registryFile, cases);
    });

    it('prints nothing when the registry has no keys', async () => {
      await writeRegistry('{"format_version":1}');

      await expectDefaultTier(files.registryFile, cases);
    });
  });
});
