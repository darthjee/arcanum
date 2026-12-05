import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SplitManifest, {
  MANIFEST_ERROR,
  SPEC_TYPES,
  SPEC_DRIVEN,
  SPEC_DRIVEN_TYPE_REFUSAL,
  blockedByEdges,
  isSpecDriven,
  isSpecFlow,
  specDrivenEdges,
  typeProblem,
  validateSetShape
} from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import SpecTypeLabels from '../../../../lib/utils/spec-hub/SpecTypeLabels.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';

const ISSUE_ID = '999';
const HUB = 'docs/agents/specs/my-topic/specs.md';

describe('SplitManifest', () => {
  const fixture = splitIssueCommandFixture();
  let manifest;

  beforeEach(() => {
    manifest = new SplitManifest(fixture.repoPath, ISSUE_ID);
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

  describe('#setType', () => {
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

  describe('#read with the spec-driven fields', () => {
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

  describe('#setMode', () => {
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

  describe('spec-driven #setType and #setHub', () => {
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

  describe('#setCoverage and #clearCoverage', () => {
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

  describe('#addEdge', () => {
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

  describe('#delete', () => {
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
});

describe('isSpecFlow', () => {
  it('is true for Flow A and Flow B only', () => {
    expect(isSpecFlow('specs-first')).toBeTrue();
    expect(isSpecFlow('specs-inline')).toBeTrue();
    expect(isSpecFlow('none')).toBeFalse();
    expect(isSpecFlow(undefined)).toBeFalse();
  });
});

describe('typeProblem', () => {
  it('allows every type its flow accepts', () => {
    expect(typeProblem('specs-first', 'implementation_split')).toBeNull();
    expect(typeProblem('specs-inline', 'implementation')).toBeNull();
    expect(typeProblem('specs-first', 'fold')).toBeNull();
  });

  it('names an unknown type and the cross-flow ones', () => {
    expect(typeProblem('specs-first', 'bogus')).toContain('invalid type');
    expect(typeProblem('specs-first', 'implementation')).toContain('only valid in flow \'specs-inline\'');
    expect(typeProblem('specs-inline', 'implementation_split')).toContain('only valid in flow \'specs-first\'');
  });
});

describe('validateSetShape', () => {
  it('accepts a Flow A set with and without enhancements', () => {
    expect(validateSetShape('specs-first', ['generation', 'implementation_split', 'fold'])).toBeNull();
    expect(validateSetShape('specs-first', [
      'generation', 'enhancement', 'enhancement', 'implementation_split', 'fold'
    ])).toBeNull();
  });

  it('accepts a Flow B set with several implementations', () => {
    expect(validateSetShape('specs-inline', [
      'generation', 'enhancement', 'implementation', 'implementation', 'fold'
    ])).toBeNull();
  });

  it('gives a Flow B set with no implementation its own reason, suggesting Flow A', () => {
    const reason = validateSetShape('specs-inline', ['generation', 'enhancement', 'fold']);

    expect(reason).toContain('at least one implementation');
    expect(reason).toContain('Flow A');
  });

  it('rejects a missing generation', () => {
    expect(validateSetShape('specs-first', ['implementation_split', 'fold']))
      .toEqual('expected generation at position 1, got implementation_split');
  });

  it('rejects a missing fold', () => {
    expect(validateSetShape('specs-first', ['generation', 'implementation_split']))
      .toEqual('expected fold at position 3, got nothing');
  });

  it('rejects out-of-order types', () => {
    expect(validateSetShape('specs-first', ['generation', 'implementation_split', 'enhancement', 'fold']))
      .toEqual('expected fold at position 3, got enhancement');
  });

  it('rejects a second implementation-split in Flow A', () => {
    expect(validateSetShape('specs-first', [
      'generation', 'implementation_split', 'implementation_split', 'fold'
    ])).toEqual('expected fold at position 3, got implementation_split');
  });

  it('rejects trailing types after the fold', () => {
    expect(validateSetShape('specs-inline', ['generation', 'implementation', 'fold', 'enhancement']))
      .toEqual('unexpected enhancement at position 4');
  });

  it('rejects an implementation type in the wrong flow', () => {
    expect(validateSetShape('specs-inline', ['generation', 'implementation_split', 'fold']))
      .toContain('at least one implementation');
  });

  it('treats flow none as always valid', () => {
    expect(validateSetShape('none', ['anything'])).toBeNull();
  });
});

describe('blockedByEdges', () => {
  it('builds the Flow B edges', () => {
    expect(blockedByEdges('specs-inline', {
      generation: ['1'],
      enhancement: ['2', '3'],
      implementation: ['4', '5'],
      fold: ['6']
    })).toEqual([
      { blocked: '2', blocker: '1' },
      { blocked: '3', blocker: '1' },
      { blocked: '4', blocker: '1' },
      { blocked: '4', blocker: '2' },
      { blocked: '4', blocker: '3' },
      { blocked: '5', blocker: '1' },
      { blocked: '5', blocker: '2' },
      { blocked: '5', blocker: '3' },
      { blocked: '6', blocker: '4' },
      { blocked: '6', blocker: '5' }
    ]);
  });

  it('builds the Flow A edges, the fold blocked by the implementation-split', () => {
    expect(blockedByEdges('specs-first', {
      generation: ['1'],
      enhancement: ['2'],
      implementation_split: ['3'],
      fold: ['4']
    })).toEqual([
      { blocked: '2', blocker: '1' },
      { blocked: '3', blocker: '1' },
      { blocked: '3', blocker: '2' },
      { blocked: '4', blocker: '3' }
    ]);
  });

  it('has no enhancement edges when there are no enhancements', () => {
    expect(blockedByEdges('specs-first', {
      generation: ['1'], implementation_split: ['2'], fold: ['3']
    })).toEqual([
      { blocked: '2', blocker: '1' },
      { blocked: '3', blocker: '2' }
    ]);
  });

  it('returns no edges for flow none', () => {
    expect(blockedByEdges('none', { generation: ['1'] })).toEqual([]);
  });
});

describe('isSpecDriven', () => {
  it('is true only for the spec_driven mode', () => {
    expect(SPEC_DRIVEN).toEqual('spec_driven');
    expect(isSpecDriven({ mode: 'spec_driven' })).toBeTrue();
    expect(isSpecDriven({ mode: 'pointer_copy' })).toBeFalse();
    expect(isSpecDriven({ mode: null })).toBeFalse();
    expect(isSpecDriven(null)).toBeFalse();
  });
});

describe('spec-driven typeProblem and validateSetShape', () => {
  it('allows only implementation', () => {
    expect(typeProblem('none', 'implementation', 'spec_driven')).toBeNull();
    expect(typeProblem('none', 'generation', 'spec_driven')).toEqual(SPEC_DRIVEN_TYPE_REFUSAL);
    expect(typeProblem('none', 'bogus', 'spec_driven')).toContain('invalid type');
  });

  it('needs at least one draft, all implementation', () => {
    expect(validateSetShape('none', ['implementation', 'implementation'], 'spec_driven')).toBeNull();
    expect(validateSetShape('none', [], 'spec_driven')).toContain('at least one');
    expect(validateSetShape('none', ['implementation', 'fold'], 'spec_driven'))
      .toEqual('expected implementation at position 2, got fold');
  });
});

describe('specDrivenEdges', () => {
  it('maps recorded draft edges to new ids and drops unmapped ones', () => {
    const manifest = {
      edges: [
        { blocked: 'b.md', blocker: 'a.md' },
        { blocked: 'c.md', blocker: 'x.md' }
      ]
    };

    expect(specDrivenEdges(manifest, { 'a.md': '10', 'b.md': '11', 'c.md': '12' }))
      .toEqual([{ blocked: '11', blocker: '10' }]);
    expect(specDrivenEdges({}, {})).toEqual([]);
  });
});
