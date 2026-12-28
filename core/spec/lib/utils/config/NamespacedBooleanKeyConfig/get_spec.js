import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import NamespacedBooleanKeyConfig from '../../../../../lib/utils/config/NamespacedBooleanKeyConfig.js';
import ConfigChain from '../../../../../../shared/lib/config/ConfigChain.js';
import KeyRegistry from '../../../../../../shared/lib/config/KeyRegistry.js';
import { namespacedBooleanKeyConfigFixture } from '../../../../support/factories/namespacedBooleanKeyConfigFixture.js';

describe('NamespacedBooleanKeyConfig #get', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson } = world;

  it('reads .<namespace>.<key>, ignoring other namespaces', async () => {
    await writeJson(world.repoFile, { other: { shared: true }, ns: { shared: false } });

    await expectAsync(world.config.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });

  it('ignores a legacy file that is present when the namespace lacks the key', async () => {
    await writeJson(world.repoFile, { ns: { unrelated: false } });
    await writeJson(world.legacyFile, { shared: true });

    await expectAsync(world.config.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });

  it('ignores a legacy file that is present for state keys', async () => {
    await writeJson(world.legacyFile, { personal: true });

    await expectAsync(world.config.get(world.dir, 'personal')).toBeResolvedTo('false\n');
  });

  it('treats a malformed new file as empty', async () => {
    await mkdir(path.dirname(world.repoFile), { recursive: true });
    await writeFile(world.repoFile, 'not json');

    await expectAsync(world.config.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });
});

describe('NamespacedBooleanKeyConfig #get for keys registered in keys.json', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson } = world;

  let registered;

  beforeEach(() => {
    const registry = new KeyRegistry({
      format_version: 1,
      keys: [
        { key: 'ns.personal', type: 'boolean', tiers: ['local'] },
        { key: 'ns.shared', type: 'boolean', tiers: ['repo'] },
        { key: 'ns.chained', type: 'boolean', tiers: ['local', 'repo', 'global'] }
      ]
    });

    registered = new NamespacedBooleanKeyConfig({
      namespace: 'ns',
      lock: world.lock,
      registry,
      configChain: new ConfigChain({ env: { HOME: world.home }, registry })
    });
  });

  it('ignores a local-only key set only in the repo or global config', async () => {
    await writeJson(world.repoFile, { ns: { personal: true } });
    await writeJson(world.globalFile, { ns: { personal: true } });

    await expectAsync(registered.get(world.dir, 'personal')).toBeResolvedTo('false\n');
  });

  it('reads a local-only key set locally', async () => {
    await writeJson(world.stateFile, { ns: { personal: true } });

    await expectAsync(registered.get(world.dir, 'personal')).toBeResolvedTo('true\n');
  });

  it('lets an explicit null fall through to the default', async () => {
    await writeJson(world.stateFile, { ns: { personal: null } });

    await expectAsync(registered.get(world.dir, 'personal')).toBeResolvedTo('false\n');
  });

  it('lets an explicit null fall through to the default, ignoring a legacy file', async () => {
    await writeJson(world.repoFile, { ns: { shared: null } });
    await writeJson(world.legacyFile, { shared: true });

    await expectAsync(registered.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });

  it('stops the chain at an explicit false', async () => {
    await writeJson(world.stateFile, { ns: { chained: false } });
    await writeJson(world.repoFile, { ns: { chained: true } });
    await writeJson(world.globalFile, { ns: { chained: true } });

    await expectAsync(registered.get(world.dir, 'chained')).toBeResolvedTo('false\n');
  });

  it('reads a multi-tier key from a lower tier when the higher ones lack it', async () => {
    await writeJson(world.globalFile, { ns: { chained: true } });

    await expectAsync(registered.get(world.dir, 'chained')).toBeResolvedTo('true\n');
  });

  it('ignores a legacy file that is present for a repo-tier key', async () => {
    await writeJson(world.legacyFile, { shared: true });

    await expectAsync(registered.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });

  it('ignores a repo-tier key set only locally', async () => {
    await writeJson(world.stateFile, { ns: { shared: true } });

    await expectAsync(registered.get(world.dir, 'shared')).toBeResolvedTo('false\n');
  });

  it('reads a repo-tier key set in the repo config', async () => {
    await writeJson(world.repoFile, { ns: { shared: true } });

    await expectAsync(registered.get(world.dir, 'shared')).toBeResolvedTo('true\n');
  });
});

describe('NamespacedBooleanKeyConfig #get for keys missing from keys.json', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson } = world;

  it('reads the new file only, keeping an explicit null', async () => {
    await writeJson(world.stateFile, { ns: { shared: true } });
    await writeJson(world.repoFile, { ns: { shared: null } });
    await writeJson(world.legacyFile, { shared: true });

    await expectAsync(world.config.get(world.dir, 'shared')).toBeResolvedTo('null\n');
  });
});
