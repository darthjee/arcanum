import { readFile } from 'node:fs/promises';
import { namespacedBooleanKeyConfigFixture } from '../../../../support/factories/namespacedBooleanKeyConfigFixture.js';

describe('NamespacedBooleanKeyConfig #set', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson, readJson } = world;

  it('preserves other top-level keys and namespace siblings', async () => {
    await writeJson(world.stateFile, { other: 1, ns: { sibling: true } });

    await world.config.set(world.dir, 'personal', 'true');

    expect(await readJson(world.stateFile)).toEqual({ other: 1, ns: { sibling: true, personal: true } });
  });

  it('ignores a legacy file that is present when the namespace exists', async () => {
    await writeJson(world.repoFile, { ns: {} });
    await writeJson(world.legacyFile, { sibling: true });

    await world.config.set(world.dir, 'shared', 'true');

    expect(await readJson(world.repoFile)).toEqual({ ns: { shared: true } });
  });

  it('ignores a legacy file that is present when the namespace is missing', async () => {
    await writeJson(world.repoFile, { other: 1 });
    await writeJson(world.legacyFile, { sibling: true });

    await world.config.set(world.dir, 'shared', 'true');

    expect(await readJson(world.repoFile)).toEqual({ other: 1, ns: { shared: true } });
  });

  it('writes just the key when the new file does not exist', async () => {
    await world.config.set(world.dir, 'shared', 'false');

    expect(await readJson(world.repoFile)).toEqual({ ns: { shared: false } });
  });

  it('writes a repo default-tier key to the repo config only', async () => {
    await world.config.set(world.dir, 'team', 'true');

    expect(await readJson(world.repoFile)).toEqual({ ns: { team: true } });
    await expectAsync(readFile(world.stateFile, 'utf8')).toBeRejected();
  });

  it('writes a global default-tier key to the global config only', async () => {
    await writeJson(world.globalFile, { other: 1 });

    await world.config.set(world.dir, 'everywhere', 'true');

    expect(await readJson(world.globalFile)).toEqual({ other: 1, ns: { everywhere: true } });
    await expectAsync(readFile(world.stateFile, 'utf8')).toBeRejected();
    await expectAsync(readFile(world.repoFile, 'utf8')).toBeRejected();
  });

  describe('when the global location cannot be resolved', () => {
    let homeless;

    beforeEach(() => {
      homeless = world.newHomelessConfig();
      spyOn(process.stderr, 'write');
      spyOn(world.lock, 'acquire').and.callThrough();
    });

    it('warns on stderr and writes nothing, without locking', async () => {
      await homeless.set(world.dir, 'everywhere', 'true');

      expect(process.stderr.write).toHaveBeenCalledWith(
        'Warning: could not resolve a global config location (no $HOME or $CLAUDE_CONFIG_DIR)'
        + ' — \'ns.everywhere\' was not written.\n'
      );
      expect(world.lock.acquire).not.toHaveBeenCalled();
      await expectAsync(readFile(world.stateFile, 'utf8')).toBeRejected();
      await expectAsync(readFile(world.repoFile, 'utf8')).toBeRejected();
    });

    it('still prints the flipped value on toggle', async () => {
      await expectAsync(homeless.toggle(world.dir, 'everywhere')).toBeResolvedTo('true\n');

      expect(process.stderr.write).toHaveBeenCalled();
    });
  });
});

describe('NamespacedBooleanKeyConfig #toggle', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson, readJson } = world;

  it('flips a global default-tier key in the global config', async () => {
    await writeJson(world.globalFile, { ns: { everywhere: true } });

    await expectAsync(world.config.toggle(world.dir, 'everywhere')).toBeResolvedTo('false\n');

    expect(await readJson(world.globalFile)).toEqual({ ns: { everywhere: false } });
  });
});
