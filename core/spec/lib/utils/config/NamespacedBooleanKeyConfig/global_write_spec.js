import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { namespacedBooleanKeyConfigFixture } from '../../../../support/factories/namespacedBooleanKeyConfigFixture.js';

describe('NamespacedBooleanKeyConfig global writes', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const { writeJson, readJson } = world;

  const wrote = (file) => `arcanum: wrote ns.everywhere to ${file}\n`;
  const unchanged = 'arcanum: ns.everywhere unchanged; no global config file written\n';
  const malformed = (file) => `Warning: ${file} is malformed — 'ns.everywhere' was not written.\n`;
  const homeUnset = 'Warning: could not resolve the shared global config (HOME is unset)'
    + ' — \'ns.everywhere\' was not written; --claude-config-dir writes to a harness file.\n';

  async function writeText(file, text) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  }

  beforeEach(() => {
    spyOn(process.stderr, 'write');
  });

  function expectReport(line) {
    expect(process.stderr.write).toHaveBeenCalledOnceWith(line);
  }

  describe('targeting', () => {
    it('updates the harness file when it defines the key', async () => {
      await writeJson(world.globalFile, { ns: { everywhere: false } });
      await writeJson(world.sharedFile, { ns: { everywhere: false } });

      await world.config.set(world.dir, 'everywhere', 'true');

      expect(await readJson(world.globalFile)).toEqual({ ns: { everywhere: true } });
      expect(await readJson(world.sharedFile)).toEqual({ ns: { everywhere: false } });
      expectReport(wrote(world.globalFile));
    });

    [
      ['omits the key', { other: 1 }],
      ['holds null for the key', { ns: { everywhere: null } }]
    ].forEach(([name, content]) => {
      it(`writes the shared file when the harness file ${name}`, async () => {
        await writeJson(world.globalFile, content);

        await world.config.set(world.dir, 'everywhere', 'true');

        expect(await readJson(world.globalFile)).toEqual(content);
        expect(await readJson(world.sharedFile)).toEqual({ ns: { everywhere: true } });
        expectReport(wrote(world.sharedFile));
      });
    });

    it('toggles the value only the shared file defines, in the shared file', async () => {
      await writeJson(world.sharedFile, { ns: { everywhere: true } });

      await expectAsync(world.config.toggle(world.dir, 'everywhere')).toBeResolvedTo('false\n');

      expect(await readJson(world.sharedFile)).toEqual({ ns: { everywhere: false } });
      await expectAsync(stat(world.globalFile)).toBeRejected();
      expectReport(wrote(world.sharedFile));
    });

    it('writes nothing for a value the target already holds', async () => {
      await writeText(world.globalFile, '{"ns":{"everywhere":true}}');

      await world.config.set(world.dir, 'everywhere', 'true');

      expect(await readFile(world.globalFile, 'utf8')).toEqual('{"ns":{"everywhere":true}}');
      expectReport(unchanged);
    });

    it('flips the chain-resolved value, so a local override decides it', async () => {
      await writeJson(world.stateFile, { ns: { everywhere: false } });
      await writeJson(world.globalFile, { ns: { everywhere: true } });

      await expectAsync(world.config.toggle(world.dir, 'everywhere')).toBeResolvedTo('true\n');

      expectReport(unchanged);
    });
  });

  describe('a refused write', () => {
    [
      ['harness file', 'globalFile', '{oops'],
      ['shared file', 'sharedFile', '[1]'],
      ['namespace value', 'sharedFile', '{"ns":1}']
    ].forEach(([name, target, text]) => {
      it(`leaves a malformed ${name} untouched on set and toggle`, async () => {
        const file = world[target];

        await writeText(file, text);

        await expectAsync(world.config.set(world.dir, 'everywhere', 'true')).toBeResolved();
        await expectAsync(world.config.toggle(world.dir, 'everywhere')).toBeResolvedTo('true\n');

        expect(await readFile(file, 'utf8')).toEqual(text);
        expect(process.stderr.write.calls.allArgs()).toEqual([[malformed(file)], [malformed(file)]]);
      });
    });

    it('warns when ~/.arcanum cannot be a directory', async () => {
      await writeText(path.dirname(world.sharedFile), 'a file');

      await world.config.set(world.dir, 'everywhere', 'true');

      expectReport(
        `Warning: could not create the global config directory for ${world.sharedFile}`
        + ' — \'ns.everywhere\' was not written.\n'
      );
    });
  });

  describe('with HOME unset', () => {
    it('skips the shared write and still prints the flipped value', async () => {
      const homeless = world.newHomelessConfig();

      await homeless.set(world.dir, 'everywhere', 'true');

      expectReport(homeUnset);
      process.stderr.write.calls.reset();

      await expectAsync(homeless.toggle(world.dir, 'everywhere')).toBeResolvedTo('true\n');

      expectReport(homeUnset);
    });

    it('writes the harness file located by CLAUDE_CONFIG_DIR when it defines the key', async () => {
      await writeJson(world.globalFile, { ns: { everywhere: false } });

      await world.newConfig({ CLAUDE_CONFIG_DIR: path.dirname(world.globalFile) })
        .set(world.dir, 'everywhere', 'true');

      expect(await readJson(world.globalFile)).toEqual({ ns: { everywhere: true } });
      expectReport(wrote(world.globalFile));
    });
  });
});
