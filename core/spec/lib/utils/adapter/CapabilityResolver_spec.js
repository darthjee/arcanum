import CapabilityResolver from '../../../../lib/utils/adapter/CapabilityResolver.js';

describe('CapabilityResolver', () => {
  const entry = (status, proof) => ({ status, mechanism: `${status}\nmechanism`, proof });
  const resolver = new CapabilityResolver({
    skill: 'demo',
    harness: 'pi',
    declaration: {
      requires: ['shell.execute', 'tty.prompt', 'context.clear', 'context.handoff', 'file.read_write'],
      alternatives: new Map([
        ['user.choice', ['tty.prompt', 'context.clear', 'shell.execute']],
        ['nothing', ['tty.prompt', 'context.handoff']]
      ])
    },
    manifest: {
      capabilities: {
        'shell.execute': entry('native', 'p.shell'),
        'context.clear': entry('emulated', 'p.clear'),
        'context.handoff': entry('emulated', 'p.handoff'),
        'tty.prompt': entry('unsupported', 'p.tty')
      }
    },
    proofs: new Set(['p.clear', 'p.tty'])
  });
  const reasons = (name) => resolver.resolve(name).failures.map((failure) => [failure.capability, failure.reason]);

  it('accepts a native capability', () => {
    expect(resolver.resolve('shell.execute')).toEqual(
      { name: 'shell.execute', available: true, capability: 'shell.execute', failures: [] }
    );
  });

  it('accepts a proven emulation', () => {
    expect(resolver.resolve('context.clear').available).toBeTrue();
  });

  it('blocks an unproven emulation', () => {
    expect(reasons('context.handoff')).toEqual([['context.handoff', 'unproven']]);
  });

  it('blocks an unsupported capability, even with a proof record', () => {
    expect(reasons('tty.prompt')).toEqual([['tty.prompt', 'unsupported']]);
  });

  it('blocks a capability the manifest lacks', () => {
    expect(reasons('file.read_write')).toEqual([['file.read_write', 'missing']]);
    expect(resolver.resolve('file.read_write').failures[0].mechanism).toEqual('');
  });

  it('blocks an undeclared name', () => {
    expect(reasons('git.operations')).toEqual([['git.operations', 'undeclared']]);
    expect(reasons('constructor')).toEqual([['constructor', 'undeclared']]);
  });

  it('selects the first available alternative in declared order', () => {
    expect(resolver.resolve('user.choice').capability).toEqual('context.clear');
  });

  it('reports why each alternative failed', () => {
    expect(reasons('nothing')).toEqual([['tty.prompt', 'unsupported'], ['context.handoff', 'unproven']]);
  });

  it('names the skill, capability, harness, reason and mechanism on one line', () => {
    const [failure] = resolver.resolve('tty.prompt').failures;

    expect(failure.mechanism).toEqual('unsupported mechanism');
    expect(failure.diagnostic).toEqual(
      'Skill \'demo\' is blocked on capability \'tty.prompt\' for harness \'pi\': unsupported '
      + '(the adapter does not support it). Mechanism: unsupported mechanism'
    );
  });
});
