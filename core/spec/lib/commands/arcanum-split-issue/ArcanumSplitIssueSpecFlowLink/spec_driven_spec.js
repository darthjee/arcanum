import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecFlowLink from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import SpecTypeLabelApplier from '../../../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';
import { installSpecDrivenHub } from '../../../../support/factories/specDrivenHub.js';
import { commandResult } from '../../../../support/factories/specDrivenWorld.js';
import {
  HUB,
  ISSUE_ID,
  POINTER,
  splitIssueSpecFlowLinkSetup
} from '../../../../support/factories/splitIssueSpecFlowLinkSetup.js';

describe('ArcanumSplitIssueSpecFlowLink spec-driven mode', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { buildWorld, draft, link, push, manifest, specLabelAdds } = fixture;

  const FOLD = 77;
  const FOLD_ISSUE = { state: 'open', labels: ['Spec Fold'] };
  const PLACEHOLDER = 'gh api -X POST repos/darthjee/arcanum/issues';
  const IMPLEMENTATION = ['implementation', 'implementation', 'implementation'];

  /**
   * Installs the hub, records the spec-driven mode and the drafts, and
   * the confirmed edges 02 <- 01 and 03 <- 02.
   * @param {object} [options] - what differs from the happy path.
   * @param {(string|null)} [options.foldedBy] - the hub's `Folded by`.
   * @param {object} [options.fold] - the fold issue's data in the world.
   * @param {object} [options.world] - more world options.
   * @returns {Promise<void>} resolves once the set passes `check`.
   */
  async function prepareSpecDriven({ foldedBy = `#${FOLD}`, fold = FOLD_ISSUE, world: worldOptions = {} } = {}) {
    buildWorld({ issueData: { [FOLD]: fold }, ...worldOptions });
    await installSpecDrivenHub(fixture.repoPath, { foldedBy });

    const dir = path.join(fixture.repoPath, 'docs/agents/issues');

    await mkdir(dir, { recursive: true });
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('spec_driven', HUB);

    for (const [index, type] of IMPLEMENTATION.entries()) {
      const name = `${ISSUE_ID}_0${index + 1}_impl.md`;

      await writeFile(path.join(dir, name), `# Impl ${index + 1}\n\nBody ${index + 1}.\n`);
      await draft('type', name, type);
    }

    await draft('edge', `${ISSUE_ID}_02_impl.md`, `${ISSUE_ID}_01_impl.md`);
    await draft('edge', `${ISSUE_ID}_03_impl.md`, `${ISSUE_ID}_02_impl.md`);
  }

  it('labels, links the confirmed edges and the fold edges', async () => {
    await prepareSpecDriven();

    const pairs = await push();

    fixture.world.issues.forEach(({ body }) => expect(body.split('\n')[0]).toEqual(POINTER));

    expect(await link(...pairs)).toEqual({
      stdout: 'FLOW=none\nMODE=spec_driven\nSTATUS=ok\nLABELED=3\nLINKED=5\nFOLD=77\n', code: 0
    });
    expect(specLabelAdds()).toEqual([
      { issue: 101, labels: ['Spec Implementation'] },
      { issue: 102, labels: ['Spec Implementation'] },
      { issue: 103, labels: ['Spec Implementation'] }
    ]);
    expect(fixture.world.dependencyPosts).toEqual([
      { blocked: 102, blocker: 101 },
      { blocked: 103, blocker: 102 },
      { blocked: FOLD, blocker: 101 },
      { blocked: FOLD, blocker: 102 },
      { blocked: FOLD, blocker: 103 }
    ]);
    expect(await manifest()).toBeNull();
  });

  it('has no implementation edges when none were confirmed, only fold edges', async () => {
    await prepareSpecDriven();
    await writeFile(fixture.repoPath + '/docs/agents/issues/999.split.json', JSON.stringify({
      ...(await manifest()), edges: []
    }));

    const pairs = await push();

    expect((await link(...pairs)).stdout).toContain('LINKED=3\nFOLD=77\n');
    expect(fixture.world.dependencyPosts.map(({ blocked }) => blocked)).toEqual([FOLD, FOLD, FOLD]);
  });

  const PROBLEMS = [
    ['the hub has no Folded by line', { foldedBy: null }],
    ['the hub\'s Folded by value is not a bare #N', { foldedBy: '#77 (x)' }],
    ['the hub\'s Folded by value is not a bare #N', { foldedBy: '77' }],
    ['#77 is not open', { fold: { ...FOLD_ISSUE, state: 'closed' } }],
    ['#77 does not carry the Spec Fold label', { fold: { ...FOLD_ISSUE, labels: ['Spec Generation'] } }],
    ['#77 is not in darthjee/arcanum', { fold: { ...FOLD_ISSUE, repository: 'other/repo' } }]
  ];

  for (const [problem, options] of PROBLEMS) {
    it(`reports FOLD=none and creates no fold links: ${problem} (${JSON.stringify(options).slice(0, 60)})`, async () => {
      await prepareSpecDriven(options);

      const outcome = await link(...await push());

      expect(outcome).toEqual({
        stdout: `FLOW=none\nMODE=spec_driven\nSTATUS=ok\nLABELED=3\nLINKED=2\nFOLD=none\nFOLD_PROBLEM=${problem}\n`,
        code: 0
      });
      expect(fixture.world.dependencyPosts.map(({ blocked }) => blocked)).not.toContain(FOLD);
      expect(await manifest()).toBeNull();
    });
  }

  it('reports a fold issue that cannot be read, without echoing anything from it', async () => {
    await prepareSpecDriven({ world: { failReadFor: [FOLD] } });

    const outcome = await link(...await push());

    expect(outcome.stdout).toContain('FOLD=none\nFOLD_PROBLEM=the fold issue could not be checked\n');
    expect(outcome.code).toEqual(0);
  });

  it('lists a failed edge with its gh command, still exits 0 and keeps the manifest', async () => {
    await prepareSpecDriven({ world: { failDependencyFor: [103] } });

    const pairs = await push();
    const outcome = await link(...pairs);

    expect(outcome).toEqual({
      stdout: 'FLOW=none\nMODE=spec_driven\nSTATUS=ok\nLABELED=3\nLINKED=4\nFOLD=77\n'
        + `FAILED_LINK=${PLACEHOLDER}/103/dependencies/blocked_by -F issue_id=5102\n`,
      code: 0
    });
    expect(await manifest()).not.toBeNull();
  });

  it('re-runs after a partial failure creating only the missing edge', async () => {
    await prepareSpecDriven({ world: { failDependencyFor: [103] } });

    const pairs = await push();

    await link(...pairs);
    fixture.world.failDependencyFor.length = 0;
    fixture.world.dependencyPosts.length = 0;

    expect(await link(...pairs)).toEqual({
      stdout: 'FLOW=none\nMODE=spec_driven\nSTATUS=ok\nLABELED=3\nLINKED=5\nFOLD=77\n', code: 0
    });
    expect(fixture.world.dependencyPosts).toEqual([{ blocked: 103, blocker: 102 }]);
    expect(await manifest()).toBeNull();
  });

  it('fails with STATUS=failed (exit 1) when a label cannot be applied, keeping the manifest', async () => {
    await prepareSpecDriven();

    const pairs = await push();
    const execFileAsync = async () => { throw new Error('rate limited'); };
    const outcome = await commandResult(() => new ArcanumSplitIssueSpecFlowLink(fixture.context, {
      githubIssueService: fixture.context._githubIssueService,
      labelApplier: new SpecTypeLabelApplier({ execFileAsync })
    }).run(ISSUE_ID, ...pairs));

    expect(outcome.code).toEqual(1);
    expect(outcome.stdout).toContain('STATUS=failed');
    expect(await manifest()).not.toBeNull();
    expect(fixture.world.dependencyPosts).toEqual([]);
  });

  it('fails when a typed draft has no created issue', async () => {
    await prepareSpecDriven();

    const outcome = await link(`${ISSUE_ID}_01_impl.md:101`);

    expect(outcome.code).toEqual(1);
    expect(outcome.stdout).toContain('has no created issue id');
  });

  it('fails on a manifest that records another type', async () => {
    await prepareSpecDriven();
    await writeFile(fixture.repoPath + '/docs/agents/issues/999.split.json', JSON.stringify({
      ...(await manifest()), types: { [`${ISSUE_ID}_01_impl.md`]: 'fold' }
    }));

    const outcome = await link(`${ISSUE_ID}_01_impl.md:101`);

    expect(outcome.code).toEqual(1);
    expect(outcome.stdout).toContain('implementation issues only');
  });

  it('fails on an unreadable manifest', async () => {
    await prepareSpecDriven();
    await writeFile(fixture.repoPath + '/docs/agents/issues/999.split.json', '{ nope');

    expect((await link(`${ISSUE_ID}_01_impl.md:101`)).code).toEqual(1);
  });

  it('skips a pointer_copy manifest like flow none', async () => {
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('pointer_copy', HUB);

    expect(await link('docs/agents/issues/999_01_a.md:101')).toEqual({
      stdout: 'FLOW=none\nSTATUS=skipped\n', code: 0
    });
    expect(await manifest()).toBeNull();
  });
});
