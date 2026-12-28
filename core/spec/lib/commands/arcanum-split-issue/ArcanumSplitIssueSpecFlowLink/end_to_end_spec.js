import {
  FLOW_A_TYPES,
  FLOW_B_TYPES,
  POINTER,
  splitIssueSpecFlowLinkSetup
} from '../../../../support/factories/splitIssueSpecFlowLinkSetup.js';

describe('ArcanumSplitIssueSpecFlowLink Flow A, end to end', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { link, push, prepare, manifest, specLabelAdds } = fixture;

  beforeEach(async () => {
    await prepare('specs-first', FLOW_A_TYPES);
  });

  it('stamps the pointer, labels every issue and creates exactly the Flow A edges', async () => {
    const pairs = await push();

    expect(pairs.length).toEqual(5);
    fixture.world.issues.forEach(({ body }) => expect(body.split('\n')[0]).toEqual(POINTER));

    const callsBeforeLink = fixture.world.calls.length;
    const outcome = await link(...pairs);

    expect(outcome).toEqual({ stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0 });
    expect(specLabelAdds()).toEqual([
      { issue: 101, labels: ['Spec Generation'] },
      { issue: 102, labels: ['Spec Enhancement'] },
      { issue: 103, labels: ['Spec Enhancement'] },
      { issue: 104, labels: ['Spec Split'] },
      { issue: 105, labels: ['Spec Fold'] }
    ]);
    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 101 },
      { blocked: 104, blocker: 101 },
      { blocked: 104, blocker: 102 },
      { blocked: 104, blocker: 103 },
      { blocked: 105, blocker: 104 }
    ]);
    expect(fixture.world.calls.length).toBeGreaterThan(callsBeforeLink);
    expect(await manifest()).toBeNull();
  });

  it('creates the missing labels once, with the canonical colors', async () => {
    await link(...await push());

    const creates = fixture.world.calls.filter((call) => call.kind === 'exec' && call.args[1] === 'create');
    const lists = fixture.world.calls.filter((call) => call.kind === 'exec' && call.args[0] === 'label' && call.args[1] === 'list');

    expect(lists.length).toEqual(1);
    expect(creates.map((call) => call.args[2])).toEqual([
      'Spec Generation', 'Spec Enhancement', 'Spec Split', 'Spec Fold'
    ]);
  });

});

describe('ArcanumSplitIssueSpecFlowLink Flow B, end to end', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { link, push, prepare, manifest, specLabelAdds } = fixture;

  it('creates exactly the Flow B edges', async () => {
    await prepare('specs-inline', FLOW_B_TYPES);

    const pairs = await push();

    fixture.world.issues.forEach(({ body }) => expect(body.split('\n')[0]).toEqual(POINTER));

    expect(await link(...pairs)).toEqual({
      stdout: 'FLOW=specs-inline\nSTATUS=ok\nLABELED=6\nLINKED=10\n', code: 0
    });
    expect(specLabelAdds().map(({ labels }) => labels[0])).toEqual([
      'Spec Generation', 'Spec Enhancement', 'Spec Enhancement',
      'Spec Implementation', 'Spec Implementation', 'Spec Fold'
    ]);
    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 101 },
      { blocked: 104, blocker: 101 },
      { blocked: 104, blocker: 102 },
      { blocked: 104, blocker: 103 },
      { blocked: 105, blocker: 101 },
      { blocked: 105, blocker: 102 },
      { blocked: 105, blocker: 103 },
      { blocked: 106, blocker: 104 },
      { blocked: 106, blocker: 105 }
    ]);
    expect(await manifest()).toBeNull();
  });

  it('has no enhancement edges without enhancements', async () => {
    await prepare('specs-inline', ['generation', 'implementation', 'fold']);

    await link(...await push());

    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 102 }
    ]);
  });
});
