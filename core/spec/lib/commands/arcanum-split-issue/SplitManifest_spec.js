import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SplitManifest, {
  MANIFEST_ERROR,
  SPEC_TYPES,
  blockedByEdges,
  isSpecFlow,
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

      expect(await manifest.read()).toEqual({ flow: 'none', hub: null, types: {} });
    });
  });

  describe('#setFlow', () => {
    it('round-trips through the file', async () => {
      await manifest.setFlow('specs-first');

      expect(await manifest.read()).toEqual({ flow: 'specs-first', hub: null, types: {} });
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
        flow: 'specs-first', hub: HUB, types: { '999_01_a.md': 'generation' }
      });
    });

    it('clears the hub and types when the flow changes', async () => {
      await manifest.setFlow('specs-first');
      await manifest.setHub(HUB);
      await manifest.setType('999_01_a.md', 'generation');
      await manifest.setFlow('specs-inline');

      expect(await manifest.read()).toEqual({ flow: 'specs-inline', hub: null, types: {} });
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
