import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  MANIFEST_ERROR,
  SPEC_TYPES,
  SPEC_DRIVEN_TYPE_REFUSAL
} from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { HUB, splitManifestSetup } from '../../../../support/factories/splitManifestSetup.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('SplitManifest #read with the spec-driven fields', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  async function writeRaw(data) {
    await mkdir(path.dirname(manifest.file), { recursive: true });
    await writeFile(manifest.file, JSON.stringify(data));
  }

  it('loads an old manifest, defaulting the new fields', async () => {
    await writeRaw({ flow: 'specs-first', hub: HUB, types: { 'a.md': 'generation' } });

    expect(await manifest.read()).toEqual({
      flow: 'specs-first', mode: null, hub: HUB, types: { 'a.md': 'generation' }, coverage: {}, edges: []
    });
  });

  it('rejects an unknown mode', async () => {
    await writeRaw({ flow: 'none', mode: 'sideways' });

    expect((await captureRejection(manifest.read())).code).toEqual(MANIFEST_ERROR.MALFORMED);
  });

  it('rejects a mode on a spec flow', async () => {
    await writeRaw({ flow: 'specs-first', mode: 'spec_driven' });

    expect((await captureRejection(manifest.read())).code).toEqual(MANIFEST_ERROR.MALFORMED);
  });

  it('rejects a malformed coverage', async () => {
    await writeRaw({ flow: 'none', mode: 'spec_driven', coverage: ['x'] });

    expect((await captureRejection(manifest.read())).code).toEqual(MANIFEST_ERROR.MALFORMED);
  });

  it('rejects malformed edges', async () => {
    await writeRaw({ flow: 'none', mode: 'spec_driven', edges: [{ blocked: 'a.md' }] });

    expect((await captureRejection(manifest.read())).code).toEqual(MANIFEST_ERROR.MALFORMED);
  });
});

describe('SplitManifest #setMode', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('round-trips the mode and hub as flow none', async () => {
    await manifest.setMode('spec_driven', HUB);

    expect(await manifest.read()).toEqual({
      flow: 'none', mode: 'spec_driven', hub: HUB, types: {}, coverage: {}, edges: []
    });
  });

  it('records pointer_copy', async () => {
    await manifest.setMode('pointer_copy', HUB);

    expect((await manifest.read()).mode).toEqual('pointer_copy');
  });

  it('is a no-op for the same mode and hub, keeping the drafts state', async () => {
    await manifest.setMode('spec_driven', HUB);
    await manifest.setType('999_01_a.md', 'implementation');
    await manifest.setMode('spec_driven', HUB);

    expect((await manifest.read()).types).toEqual({ '999_01_a.md': 'implementation' });
  });

  it('resets the state when the mode changes', async () => {
    await manifest.setMode('spec_driven', HUB);
    await manifest.setType('999_01_a.md', 'implementation');
    await manifest.setMode('pointer_copy', HUB);

    expect((await manifest.read()).types).toEqual({});
  });

  it('records a null hub for an invalid pointer', async () => {
    await manifest.setMode('spec_driven', null);

    expect((await manifest.read()).hub).toBeNull();
    expect((await manifest.read()).mode).toEqual('spec_driven');
  });

  it('rejects an unknown mode and an invalid hub', async () => {
    expect((await captureRejection(manifest.setMode('x', HUB))).code).toEqual(MANIFEST_ERROR.INVALID);
    expect((await captureRejection(manifest.setMode('spec_driven', 'docs/x.md'))).code)
      .toEqual(MANIFEST_ERROR.INVALID);
    expect(await manifest.read()).toBeNull();
  });
});

describe('SplitManifest spec-driven #setType and #setHub', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  beforeEach(async () => {
    await manifest.setMode('spec_driven', HUB);
  });

  it('accepts implementation', async () => {
    await manifest.setType('999_01_a.md', 'implementation');

    expect((await manifest.read()).types).toEqual({ '999_01_a.md': 'implementation' });
  });

  for (const type of SPEC_TYPES.filter((entry) => entry !== 'implementation')) {
    it(`refuses ${type}`, async () => {
      const error = await captureRejection(manifest.setType('999_01_a.md', type));

      expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
      expect(error.message).toEqual(SPEC_DRIVEN_TYPE_REFUSAL);
    });
  }

  it('words the refusal as the contract says', () => {
    expect(SPEC_DRIVEN_TYPE_REFUSAL).toEqual(
      'a spec-driven split creates implementation issues only; a new spec cycle needs a new epic'
    );
  });

  it('accepts a hub', async () => {
    await manifest.setHub('docs/agents/specs/other.md');

    expect((await manifest.read()).hub).toEqual('docs/agents/specs/other.md');
  });
});

describe('SplitManifest #setCoverage and #clearCoverage', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('records and clears a title and a waiver', async () => {
    await manifest.setMode('spec_driven', HUB);
    await manifest.setCoverage('`a.md`', { title: 'Shared resolver' });
    await manifest.setCoverage('`b.md`', { waived: 'build history' });

    expect((await manifest.read()).coverage).toEqual({
      '`a.md`': { title: 'Shared resolver' },
      '`b.md`': { waived: 'build history' }
    });

    await manifest.clearCoverage('`a.md`');
    await manifest.clearCoverage('`nope`');

    expect((await manifest.read()).coverage).toEqual({ '`b.md`': { waived: 'build history' } });
  });

  it('rejects an empty or malformed entry', async () => {
    await manifest.setMode('spec_driven', HUB);

    for (const entry of [{}, { title: '' }, { waived: ' ' }, { title: 'a', waived: 'b' }, { other: 'x' }, null]) {
      expect((await captureRejection(manifest.setCoverage('`a.md`', entry))).code).toEqual(MANIFEST_ERROR.INVALID);
    }
  });

  it('needs a spec-driven manifest', async () => {
    await manifest.setFlow('none');

    expect((await captureRejection(manifest.setCoverage('`a.md`', { title: 't' }))).code)
      .toEqual(MANIFEST_ERROR.NO_FLOW);
    expect((await captureRejection(manifest.clearCoverage('`a.md`'))).code).toEqual(MANIFEST_ERROR.NO_FLOW);
  });
});

describe('SplitManifest #addEdge', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  beforeEach(async () => {
    await manifest.setMode('spec_driven', HUB);
  });

  it('records an edge once', async () => {
    await manifest.addEdge('b.md', 'a.md');
    await manifest.addEdge('b.md', 'a.md');

    expect((await manifest.read()).edges).toEqual([{ blocked: 'b.md', blocker: 'a.md' }]);
  });

  it('rejects a self-edge', async () => {
    const error = await captureRejection(manifest.addEdge('a.md', 'a.md'));

    expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
    expect((await manifest.read()).edges).toEqual([]);
  });

  it('rejects a direct and a transitive cycle', async () => {
    await manifest.addEdge('b.md', 'a.md');
    await manifest.addEdge('c.md', 'b.md');

    expect((await captureRejection(manifest.addEdge('a.md', 'b.md'))).code).toEqual(MANIFEST_ERROR.INVALID);
    expect((await captureRejection(manifest.addEdge('a.md', 'c.md'))).code).toEqual(MANIFEST_ERROR.INVALID);
    expect((await manifest.read()).edges.length).toEqual(2);
  });

  it('allows a diamond', async () => {
    await manifest.addEdge('b.md', 'a.md');
    await manifest.addEdge('c.md', 'a.md');
    await manifest.addEdge('d.md', 'b.md');
    await manifest.addEdge('d.md', 'c.md');

    expect((await manifest.read()).edges.length).toEqual(4);
  });

  it('needs a spec-driven manifest', async () => {
    await manifest.setFlow('none');

    expect((await captureRejection(manifest.addEdge('b.md', 'a.md'))).code).toEqual(MANIFEST_ERROR.NO_FLOW);
  });
});
