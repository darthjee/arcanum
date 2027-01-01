import AdapterManifestValidator from '../../../../lib/utils/adapter/AdapterManifestValidator.js';
import { INSTALL_ROOT } from '../../../../lib/utils/file/InstallRoot.js';

describe('checked-in adapter manifests', () => {
  const validator = new AdapterManifestValidator({ rootDir: INSTALL_ROOT });

  for (const harness of ['claude-code', 'pi']) {
    it(`accepts the ${harness} manifest`, async () => {
      await expectAsync(validator.load(harness)).toBeResolved();
    });
  }

  it('declares no unsupported capability for claude-code', async () => {
    const { capabilities } = await validator.load('claude-code');
    const unsupported = Object.keys(capabilities).filter((id) => capabilities[id].status === 'unsupported');

    expect(unsupported).toEqual([]);
  });
});
