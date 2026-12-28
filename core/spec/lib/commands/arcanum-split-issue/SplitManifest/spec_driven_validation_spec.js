import {
  SPEC_DRIVEN,
  SPEC_DRIVEN_TYPE_REFUSAL,
  isSpecDriven,
  specDrivenEdges,
  typeProblem,
  validateSetShape
} from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';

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
