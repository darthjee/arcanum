import {
  blockedByEdges,
  isSpecFlow,
  typeProblem,
  validateSetShape
} from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';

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
