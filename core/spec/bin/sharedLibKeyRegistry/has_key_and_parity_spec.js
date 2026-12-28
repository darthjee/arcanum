import path from 'node:path';
import KeyRegistry from '../../../../shared/lib/config/KeyRegistry.js';
import {
  TIERS, allowsTier, defaultTier, describeKeyRegistry, hasKey
} from '../../support/factories/keyRegistryShell.js';

// Unit specs for `key_registry_has_key` in arcanum/_lib/key_registry.sh,
// and parity of the shell lookups with KeyRegistry on the installed
// keys.json (issues #903, #905).

describeKeyRegistry('key_registry_has_key', ({ files, writeKeys }) => {
  beforeEach(async () => {
    await writeKeys([
      { key: 'a.b', tiers: ['local'] },
      { key: 'c.<x>', tiers: ['repo'] }
    ]);
  });

  it('exits 0 for exact and wildcard matches', async () => {
    const { codes, stderr } = await hasKey(files.registryFile, ['a.b', 'c.anything']);

    expect(codes).toEqual(['0', '0']);
    expect(stderr).toEqual('');
  });

  it('exits 1 for unknown or malformed keys', async () => {
    const { codes, stderr } = await hasKey(files.registryFile, ['no.such.key', 'a', 'a..b', 'a.b c', '']);

    expect(codes).toEqual(['1', '1', '1', '1', '1']);
    expect(stderr).toEqual('');
  });

  it('exits 1 for a missing registry', async () => {
    const { codes, stderr } = await hasKey(path.join(files.tempDir, 'missing.json'), ['a.b', 'c.anything']);

    expect(codes).toEqual(['1', '1']);
    expect(stderr).toEqual('');
  });
});

describeKeyRegistry('parity with KeyRegistry#allowsTier on the installed keys.json', () => {
  const registry = new KeyRegistry();
  const concreteKeys = registry.entries().map(
    ({ key }) => key.split('.').map((segment) => (/^<.+>$/.test(segment) ? 'sample' : segment)).join('.')
  );
  const keys = [...concreteKeys, 'git.agents', 'no.such.key', 'git.bad key'];
  const pairs = keys.flatMap((key) => TIERS.map((tier) => [key, tier]));

  it('prints what the JS registry returns for every entry and tier', async () => {
    const { results, codes, stderr } = await allowsTier(undefined, pairs);
    const expected = pairs.map(([key, tier]) => String(registry.allowsTier(key, tier)));

    expect(results.map((result, index) => `${pairs[index].join(' ')} => ${result}`))
      .toEqual(expected.map((result, index) => `${pairs[index].join(' ')} => ${result}`));
    expect(codes).toEqual(pairs.map(() => '0'));
    expect(stderr).toEqual('');
  });
});

describeKeyRegistry('parity with KeyRegistry#defaultTier on the installed keys.json', () => {
  const registry = new KeyRegistry();
  const concreteKeys = registry.entries().map(
    ({ key }) => key.split('.').map((segment) => (/^<.+>$/.test(segment) ? 'sample' : segment)).join('.')
  );
  const keys = [...concreteKeys, 'git.agents', 'no.such.key', 'git.bad key'];

  it('prints what the JS registry returns for every entry', async () => {
    const { results, codes, stderr } = await defaultTier(undefined, keys);
    const expected = keys.map((key) => registry.defaultTier(key) ?? '');

    expect(results.map((result, index) => `${keys[index]} => ${result}`))
      .toEqual(expected.map((result, index) => `${keys[index]} => ${result}`));
    expect(codes).toEqual(keys.map(() => '0'));
    expect(stderr).toEqual('');
  });
});
