import { registryDefault } from '../../../../support/factories/keyRegistryDefaultsNodeCases.js';
import { defaultsDriftWorld, shellCases } from '../../../../support/factories/keyRegistryDefaultsShell.js';

describe('keys.json defaults drift shell defaults', () => {
  const world = defaultsDriftWorld();

  for (const [key, actual] of Object.entries(shellCases(world))) {
    it(`match keys.json for ${key}`, async () => {
      expect(await actual()).toEqual(registryDefault(key));
    }, 30000);
  }
});
