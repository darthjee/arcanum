import SplitFlowConfig, { SPEC_FLOWS } from '../../../../../lib/utils/config/SplitFlowConfig.js';
import ConfigChain from '../../../../../../shared/lib/config/ConfigChain.js';
import { nodeCases, registry, registryDefault } from '../../../../support/factories/keyRegistryDefaultsNodeCases.js';
import { defaultsDriftWorld, shellCases } from '../../../../support/factories/keyRegistryDefaultsShell.js';

describe('keys.json defaults drift', () => {
  const world = defaultsDriftWorld();
  const nodes = nodeCases(world);

  it('covers every registry key that has a default', () => {
    const withDefault = registry.entries().filter((entry) => 'default' in entry).map((entry) => entry.key);
    const covered = new Set([...Object.keys(nodes), ...Object.keys(shellCases(world))]);

    expect(withDefault.filter((key) => !covered.has(key))).toEqual([]);
  });

  describe('Node defaults', () => {
    for (const [key, actual] of Object.entries(nodes)) {
      it(`match keys.json for ${key}`, async () => {
        expect(await actual()).toEqual(registryDefault(key));
      });
    }
  });

  describe('arcanum-split-issue keys', () => {
    it('lists the same spec_flow values as keys.json', () => {
      const entry = registry.entries().find((item) => item.key === 'arcanum-split-issue.spec_flow');

      expect(SPEC_FLOWS).toEqual(entry.values);
    });

    it('resolves the keys.json defaults with no config present', async () => {
      const config = new SplitFlowConfig({ configChain: new ConfigChain({ env: { CLAUDE_CONFIG_DIR: world.configDir } }) });
      const { specFlow, askSpecFlow } = await config.resolve(world.repoPath);

      expect(specFlow).toEqual(registryDefault('arcanum-split-issue.spec_flow'));
      expect(askSpecFlow).toEqual(registryDefault('arcanum-split-issue.ask_spec_flow'));
    });
  });
});
