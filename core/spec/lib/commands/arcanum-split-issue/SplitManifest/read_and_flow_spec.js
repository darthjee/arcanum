import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  MANIFEST_ERROR,
  SPEC_TYPES
} from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import SpecTypeLabels from '../../../../../lib/utils/spec-hub/SpecTypeLabels.js';
import { HUB, ISSUE_ID, splitManifestSetup } from '../../../../support/factories/splitManifestSetup.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('SplitManifest', () => {
  const fixture = splitManifestSetup();
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('lives next to the drafts, with a dot after the id', () => {
    expect(manifest.file).toEqual(path.join(fixture.repoPath, 'docs/agents/issues', `${ISSUE_ID}.split.json`));
  });

  describe('SPEC_TYPES', () => {
    it('is the type keys of SpecTypeLabels.TYPES', () => {
      expect(SPEC_TYPES).toEqual(SpecTypeLabels.TYPES.map((entry) => entry.type));
      expect(SPEC_TYPES).toContain('implementation_split');
    });
  });

  describe('#read', () => {
    it('returns null when the file is absent', async () => {
      expect(await manifest.read()).toBeNull();
    });

    it('throws a MALFORMED error on invalid JSON', async () => {
      await mkdir(path.dirname(manifest.file), { recursive: true });
      await writeFile(manifest.file, '{ nope');

      const error = await captureRejection(manifest.read());

      expect(error.code).toEqual(MANIFEST_ERROR.MALFORMED);
      expect(error.message).toContain('malformed split manifest');
    });

    it('throws a MALFORMED error when the flow is missing or unknown', async () => {
      await mkdir(path.dirname(manifest.file), { recursive: true });
      await writeFile(manifest.file, JSON.stringify({ flow: 'sideways' }));

      const error = await captureRejection(manifest.read());

      expect(error.code).toEqual(MANIFEST_ERROR.MALFORMED);
    });

    it('fills a missing hub and types with defaults', async () => {
      await mkdir(path.dirname(manifest.file), { recursive: true });
      await writeFile(manifest.file, JSON.stringify({ flow: 'none' }));

      expect(await manifest.read()).toEqual({ flow: 'none', mode: null, hub: null, types: {}, coverage: {}, edges: [] });
    });
  });

  describe('#setFlow', () => {
    it('round-trips through the file', async () => {
      await manifest.setFlow('specs-first');

      expect(await manifest.read()).toEqual({
        flow: 'specs-first', mode: null, hub: null, types: {}, coverage: {}, edges: []
      });
    });

    it('rejects an unknown flow and writes nothing', async () => {
      const error = await captureRejection(manifest.setFlow('sideways'));

      expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
      expect(await manifest.read()).toBeNull();
    });

    it('keeps the hub and types when the flow is unchanged', async () => {
      await manifest.setFlow('specs-first');
      await manifest.setHub(HUB);
      await manifest.setType('999_01_a.md', 'generation');
      await manifest.setFlow('specs-first');

      expect(await manifest.read()).toEqual({
        flow: 'specs-first', mode: null, hub: HUB, types: { '999_01_a.md': 'generation' }, coverage: {}, edges: []
      });
    });

    it('clears the hub and types when the flow changes', async () => {
      await manifest.setFlow('specs-first');
      await manifest.setHub(HUB);
      await manifest.setType('999_01_a.md', 'generation');
      await manifest.setFlow('specs-inline');

      expect(await manifest.read()).toEqual({
        flow: 'specs-inline', mode: null, hub: null, types: {}, coverage: {}, edges: []
      });
    });

    it('clears the mode', async () => {
      await manifest.setMode('spec_driven', HUB);
      await manifest.setFlow('none');

      expect(await manifest.read()).toEqual({
        flow: 'none', mode: null, hub: null, types: {}, coverage: {}, edges: []
      });
    });

    it('writes an old-shape file for a flow without a mode', async () => {
      await manifest.setFlow('none');

      expect(JSON.parse(await readFile(manifest.file, 'utf8'))).toEqual({ flow: 'none', hub: null, types: {} });
    });

    it('leaves no temporary file behind', async () => {
      await manifest.setFlow('none');

      expect(await readdir(path.dirname(manifest.file))).toEqual([`${ISSUE_ID}.split.json`]);
    });
  });

  describe('#setHub', () => {
    it('records a valid hub path', async () => {
      await manifest.setFlow('specs-inline');
      await manifest.setHub(HUB);

      expect((await manifest.read()).hub).toEqual(HUB);
    });

    it('rejects a path outside the allowlist', async () => {
      await manifest.setFlow('specs-inline');

      const error = await captureRejection(manifest.setHub('docs/agents/plans/x.md'));

      expect(error.code).toEqual(MANIFEST_ERROR.INVALID);
      expect((await manifest.read()).hub).toBeNull();
    });

    it('fails with NO_FLOW when nothing is recorded', async () => {
      const error = await captureRejection(manifest.setHub(HUB));

      expect(error.code).toEqual(MANIFEST_ERROR.NO_FLOW);
    });

    it('fails with NO_FLOW for flow none', async () => {
      await manifest.setFlow('none');

      const error = await captureRejection(manifest.setHub(HUB));

      expect(error.code).toEqual(MANIFEST_ERROR.NO_FLOW);
    });
  });
});
