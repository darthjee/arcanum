import ArcanumSplitIssueSpecFlowLink from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js';
import SpecTypeLabelApplier from '../../../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';
import { commandResult } from '../../../../support/factories/specDrivenWorld.js';
import {
  FLOW_A_TYPES,
  FLOW_B_TYPES,
  ISSUE_ID,
  POINTER,
  splitIssueSpecFlowLinkSetup
} from '../../../../support/factories/splitIssueSpecFlowLinkSetup.js';

const SPAN = '<!-- fold-issue -->the sub-issue of #999 labelled `Spec Fold`<!-- /fold-issue -->';
const MARKED_BODY = `Body 1.\n\n- **Folded by:** ${SPAN}\n\nAfter the span.`;

describe('ArcanumSplitIssueSpecFlowLink fold number stamp', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { buildWorld, link, push, prepare, manifest } = fixture;

  const stamped = (number) => `<!-- fold-issue -->#${number}<!-- /fold-issue -->`;

  [['specs-first', FLOW_A_TYPES, 105], ['specs-inline', FLOW_B_TYPES, 106]].forEach(([flow, types, fold]) => {
    it(`writes the fold number into the generation body only, in ${flow}`, async () => {
      await prepare(flow, types, { generationBody: MARKED_BODY });

      const pairs = await push();
      const before = fixture.world.issues[0].body;

      expect(before).toContain(SPAN);
      expect((await link(...pairs)).code).toEqual(0);
      expect(fixture.world.updates).toEqual([{ number: 101, body: before.replace(SPAN, stamped(fold)) }]);
      expect(fixture.world.updates[0].body.split('\n')[0]).toEqual(POINTER);
    });
  });

  it('does not update a body without markers', async () => {
    await prepare('specs-first', FLOW_A_TYPES);

    expect((await link(...await push())).code).toEqual(0);
    expect(fixture.world.updates).toEqual([]);
  });

  it('makes no update on a re-run', async () => {
    await prepare('specs-first', FLOW_A_TYPES, { generationBody: MARKED_BODY });

    const pairs = await push();

    await link(...pairs);
    await prepare('specs-first', FLOW_A_TYPES);

    expect((await link(...pairs)).code).toEqual(0);
    expect(fixture.world.updates.length).toEqual(1);
  });

  it('keeps the manifest when the update fails, and a re-run finishes', async () => {
    buildWorld({ failUpdateFor: [101] });
    await prepare('specs-first', FLOW_A_TYPES, { generationBody: MARKED_BODY });

    const pairs = await push();

    expect(await link(...pairs)).toEqual({
      stdout: 'STATUS=failed\nERROR=Error: could not update issue #101 on darthjee/arcanum\n', code: 1
    });
    expect(await manifest()).not.toBeNull();

    fixture.world.failUpdateFor.length = 0;

    expect(await link(...pairs)).toEqual({
      stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0
    });
    expect(fixture.world.updates.length).toEqual(1);
    expect(fixture.world.updates[0].body).toContain(stamped(105));
    expect(await manifest()).toBeNull();
  });
});

describe('ArcanumSplitIssueSpecFlowLink idempotence', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { buildWorld, link, push, prepare } = fixture;

  it('succeeds when a label and a dependency already exist, creating only the rest', async () => {
    buildWorld({ labels: ['Spec Generation'], blockers: { 102: [101] } });
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();
    const outcome = await link(...pairs);

    expect(outcome).toEqual({ stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0 });
    expect(fixture.world.dependencyPosts.length).toEqual(5);
    expect(fixture.world.dependencyPosts).not.toContain({ blocked: 102, blocker: 101 });
    expect(fixture.world.calls.filter((call) => call.kind === 'exec' && call.args[1] === 'create').length).toEqual(3);
  });

  it('a full re-run posts nothing', async () => {
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();

    await link(...pairs);

    const posts = fixture.world.dependencyPosts.length;

    await prepare('specs-first', FLOW_A_TYPES);

    expect((await link(...pairs)).code).toEqual(0);
    expect(fixture.world.dependencyPosts.length).toEqual(posts);
  });
});

describe('ArcanumSplitIssueSpecFlowLink partial failure', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { buildWorld, link, push, prepare, manifest } = fixture;

  it('keeps the manifest, then a re-run adds only what is missing', async () => {
    buildWorld({ failDependencyFor: [104] });
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();
    const failed = await link(...pairs);

    expect(failed.code).toEqual(1);
    expect(failed.stdout).toMatch(/^STATUS=failed\nERROR=could not add blocker #\d+ to issue #104 on darthjee\/arcanum\n$/);
    expect(await manifest()).not.toBeNull();
    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 101 }
    ]);

    fixture.world.failDependencyFor.length = 0;

    expect(await link(...pairs)).toEqual({
      stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0
    });
    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 101 },
      { blocked: 104, blocker: 101 },
      { blocked: 104, blocker: 102 },
      { blocked: 104, blocker: 103 },
      { blocked: 105, blocker: 104 }
    ]);
    expect(await manifest()).toBeNull();
  });

  it('keeps the manifest when a label cannot be applied', async () => {
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();
    const execFileAsync = async (file, args) => {
      if (args[0] === 'label' && args[1] === 'create') {
        throw new Error('rate limited');
      }

      return fixture.world.execFileAsync(file, args);
    };
    const outcome = await commandResult(() => new ArcanumSplitIssueSpecFlowLink(fixture.context, {
      githubIssueService: fixture.context._githubIssueService,
      labelApplier: new SpecTypeLabelApplier({ execFileAsync })
    }).run(ISSUE_ID, ...pairs));

    expect(outcome.code).toEqual(1);
    expect(outcome.stdout).toContain('STATUS=failed\nERROR=gh label create failed');
    expect(await manifest()).not.toBeNull();
    expect(fixture.world.dependencyPosts).toEqual([]);
  });
});
