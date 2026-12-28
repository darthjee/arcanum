import {
  MANIFEST_ERROR
} from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { splitManifestSetup } from '../../../../support/factories/splitManifestSetup.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('SplitManifest #setType', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('records the type under the draft basename', async () => {
    await manifest.setFlow('specs-first');
    await manifest.setType('999_02_b.md', 'enhancement');

    expect((await manifest.read()).types).toEqual({ '999_02_b.md': 'enhancement' });
  });

  it('rejects an unknown type', async () => {
    await manifest.setFlow('specs-first');

    const error = await captureRejection(manifest.setType('999_01_a.md', 'bogus'));

    expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
  });

  it('allows implementation_split in Flow A only', async () => {
    await manifest.setFlow('specs-first');
    await manifest.setType('999_03_c.md', 'implementation_split');
    await manifest.setFlow('specs-inline');

    const error = await captureRejection(manifest.setType('999_03_c.md', 'implementation_split'));

    expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
  });

  it('allows implementation in Flow B only', async () => {
    await manifest.setFlow('specs-inline');
    await manifest.setType('999_03_c.md', 'implementation');
    await manifest.setFlow('specs-first');

    const error = await captureRejection(manifest.setType('999_03_c.md', 'implementation'));

    expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
  });

  it('fails with NO_FLOW when no spec flow is recorded', async () => {
    const error = await captureRejection(manifest.setType('999_01_a.md', 'generation'));

    expect(error.code).toEqual(MANIFEST_ERROR.NO_FLOW);
  });
});

describe('SplitManifest #delete', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('removes the file', async () => {
    await manifest.setFlow('none');
    await manifest.delete();

    expect(await manifest.read()).toBeNull();
  });

  it('succeeds when the file is already absent', async () => {
    await expectAsync(manifest.delete()).toBeResolved();
    await expectAsync(manifest.delete()).toBeResolved();
  });
});
