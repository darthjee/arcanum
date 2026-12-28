import path from 'node:path';
import { describeKeyRegistry, expectAllowsTier } from '../../support/factories/keyRegistryShell.js';

// Unit specs for `key_registry_allows_tier` in arcanum/_lib/key_registry.sh
// (issues #903, #905), the shell mirror of KeyRegistry#allowsTier.
// Lookups are batched into one bash invocation per case to keep the
// spec fast.

describeKeyRegistry('key_registry_allows_tier', ({ files, writeRegistry, writeKeys }) => {
  describe('with an exact entry', () => {
    beforeEach(async () => {
      await writeKeys([{ key: 'a.b', tiers: ['local', 'repo'] }]);
    });

    it('prints true for a listed tier and false for an unlisted one', async () => {
      await expectAllowsTier(files.registryFile, [
        ['a.b', 'local', 'true'],
        ['a.b', 'repo', 'true'],
        ['a.b', 'global', 'false']
      ]);
    });
  });

  describe('with a wildcard entry', () => {
    beforeEach(async () => {
      await writeKeys([{ key: 'a.<x>.c', tiers: ['repo'] }]);
    });

    it('matches a concrete key with the same segment count', async () => {
      await expectAllowsTier(files.registryFile, [
        ['a.anything.c', 'repo', 'true'],
        ['a.anything.c', 'local', 'false']
      ]);
    });

    it('prints null for a key with a different segment count', async () => {
      await expectAllowsTier(files.registryFile, [
        ['a.c', 'repo', 'null'],
        ['a.x.y.c', 'repo', 'null'],
        ['a.x.d', 'repo', 'null']
      ]);
    });
  });

  describe('with both an exact and a wildcard entry matching', () => {
    beforeEach(async () => {
      await writeKeys([
        { key: 'a.<x>', tiers: ['global'] },
        { key: 'a.b', tiers: ['local'] }
      ]);
    });

    it('uses the exact entry', async () => {
      await expectAllowsTier(files.registryFile, [
        ['a.b', 'local', 'true'],
        ['a.b', 'global', 'false'],
        ['a.other', 'global', 'true'],
        ['a.other', 'local', 'false']
      ]);
    });
  });

  describe('with two wildcard entries matching', () => {
    it('uses the first one in registry order', async () => {
      await writeKeys([
        { key: 'a.<x>.c', tiers: ['local'] },
        { key: 'a.b.<y>', tiers: ['global'] }
      ]);

      await expectAllowsTier(files.registryFile, [
        ['a.b.c', 'local', 'true'],
        ['a.b.c', 'global', 'false']
      ]);
    });

    it('follows the registry order when it is reversed', async () => {
      await writeKeys([
        { key: 'a.b.<y>', tiers: ['global'] },
        { key: 'a.<x>.c', tiers: ['local'] }
      ]);

      await expectAllowsTier(files.registryFile, [
        ['a.b.c', 'local', 'false'],
        ['a.b.c', 'global', 'true']
      ]);
    });
  });

  describe('with unknown, non-leaf or malformed keys', () => {
    beforeEach(async () => {
      await writeKeys([{ key: 'a.b.c', tiers: ['local', 'repo', 'global'] }]);
    });

    it('prints null', async () => {
      await expectAllowsTier(files.registryFile, [
        ['no.such.key', 'local', 'null'],
        ['a.b', 'local', 'null'],
        ['a..b', 'local', 'null'],
        ['a.b c', 'local', 'null'],
        ['', 'local', 'null']
      ]);
    });
  });

  describe('with an invalid tier name', () => {
    beforeEach(async () => {
      await writeKeys([{ key: 'a.b', tiers: ['local'] }]);
    });

    it('prints null', async () => {
      await expectAllowsTier(files.registryFile, [
        ['a.b', 'local2', 'null'],
        ['a.b', '', 'null']
      ]);
    });
  });

  describe('with registry problems', () => {
    const cases = [
      ['a.b', 'local', 'null'],
      ['a.<x>', 'repo', 'null']
    ];

    it('prints null when the registry file is missing', async () => {
      await expectAllowsTier(path.join(files.tempDir, 'missing.json'), cases);
    });

    it('prints null when the registry is not valid JSON', async () => {
      await writeRegistry('{ not json');

      await expectAllowsTier(files.registryFile, cases);
    });

    it('prints null when the registry has no keys', async () => {
      await writeRegistry('{"format_version":1}');

      await expectAllowsTier(files.registryFile, cases);
    });
  });
});
