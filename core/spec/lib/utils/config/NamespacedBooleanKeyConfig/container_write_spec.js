import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { namespacedBooleanKeyConfigFixture } from '../../../../support/factories/namespacedBooleanKeyConfigFixture.js';

// Inside a container (`ARCANUM_IN_DOCKER=1`) the global config files are
// read-only: a global write is refused with the shell writer's warning,
// does not fail and creates nothing.

describe('NamespacedBooleanKeyConfig global writes inside a container', () => {
  const world = namespacedBooleanKeyConfigFixture();
  const refused = 'Warning: global config files are read-only inside a container'
    + ' — \'ns.everywhere\' was not written.\n';

  let config;

  beforeEach(() => {
    spyOn(process.stderr, 'write');
    config = world.newConfig({
      ARCANUM_IN_DOCKER: '1',
      HOME: path.join(world.dir, 'container-home'),
      ARCANUM_HOST_HOME: world.home,
      CLAUDE_CONFIG_DIR: path.join(world.home, '.claude')
    });
  });

  [
    ['set', () => config.set(world.dir, 'everywhere', 'true'), undefined],
    ['toggle', () => config.toggle(world.dir, 'everywhere'), 'true\n']
  ].forEach(([name, call, result]) => {
    it(`refuses a ${name}, creating nothing`, async () => {
      await expectAsync(call()).toBeResolvedTo(result);

      expect(process.stderr.write).toHaveBeenCalledOnceWith(refused);
      expect(await readdir(world.dir)).toEqual([]);
    });

    it(`refuses a ${name}, leaving existing files untouched`, async () => {
      const content = { ns: { everywhere: false } };

      await world.writeJson(world.globalFile, content);
      await world.writeJson(world.sharedFile, content);

      await expectAsync(call()).toBeResolvedTo(result);

      expect(process.stderr.write).toHaveBeenCalledOnceWith(refused);
      for (const file of [world.globalFile, world.sharedFile]) {
        expect(await readdir(path.dirname(file))).toEqual([path.basename(file)]);
        expect(await readFile(file, 'utf8')).toEqual(JSON.stringify(content));
      }
    });
  });
});
