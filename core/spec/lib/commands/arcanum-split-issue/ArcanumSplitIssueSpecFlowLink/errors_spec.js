import { readFile, writeFile } from 'node:fs/promises';
import ArcanumSplitIssueSpecFlowLink from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import IssueClientFactory from '../../../../../lib/utils/github/IssueClientFactory.js';
import SpecTypeLabelApplier from '../../../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';
import { commandResult } from '../../../../support/factories/specDrivenWorld.js';
import {
  FLOW_A_TYPES,
  ISSUE_ID,
  splitIssueSpecFlowLinkSetup
} from '../../../../support/factories/splitIssueSpecFlowLinkSetup.js';

describe('ArcanumSplitIssueSpecFlowLink', () => {
  const fixture = splitIssueSpecFlowLinkSetup();
  const { link, push, prepare, manifest } = fixture;

  describe('flow none and no manifest', () => {
    it('makes no gh or REST call and deletes the manifest for flow none', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('none');

      expect(await link('docs/agents/issues/999_01_a.md:101')).toEqual({
        stdout: 'FLOW=none\nSTATUS=skipped\n', code: 0
      });
      expect(fixture.world.calls).toEqual([]);
      expect(await manifest()).toBeNull();
    });

    it('makes no call when there is no manifest', async () => {
      expect(await link('docs/agents/issues/999_01_a.md:101')).toEqual({
        stdout: 'FLOW=none\nSTATUS=skipped\n', code: 0
      });
      expect(fixture.world.calls).toEqual([]);
    });

    it('is skipped even with no pairs', async () => {
      expect((await link()).stdout).toEqual('FLOW=none\nSTATUS=skipped\n');
    });
  });

  describe('errors, with nothing applied and the manifest kept', () => {
    beforeEach(async () => {
      await prepare('specs-first', ['generation', 'implementation_split', 'fold']);
    });

    it('fails on a pair whose draft has no recorded type', async () => {
      const outcome = await link(`docs/agents/issues/${ISSUE_ID}_09_unknown.md:101`);

      expect(outcome).toEqual({
        stdout: `STATUS=failed\nERROR=draft ${ISSUE_ID}_09_unknown.md has no type recorded\n`, code: 1
      });
      expect(fixture.world.calls).toEqual([]);
      expect(await manifest()).not.toBeNull();
    });

    it('fails when a typed draft has no created issue', async () => {
      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`, `${ISSUE_ID}_02_implementation_split.md:102`);

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain(`typed draft ${ISSUE_ID}_03_fold.md has no created issue id`);
      expect(fixture.world.calls).toEqual([]);
    });

    it('fails on a draft listed twice', async () => {
      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`, `${ISSUE_ID}_01_generation.md:102`);

      expect(outcome.stdout).toContain('appears more than once');
    });

    ['no-colon', 'a.md:', ':101', 'a.md:abc', 'a.md:1:2x'].forEach((pair) => {
      it(`fails on the malformed pair '${pair}'`, async () => {
        const outcome = await link(pair);

        expect(outcome.code).toEqual(1);
        expect(outcome.stdout).toMatch(/^STATUS=failed\nERROR=invalid pair/);
        expect(fixture.world.calls).toEqual([]);
      });
    });

    it('fails on a non-numeric issue id', async () => {
      const outcome = await commandResult(() => new ArcanumSplitIssueSpecFlowLink(fixture.context).run('abc'));

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain('STATUS=failed\nERROR=Usage: spec_flow_link.sh');
    });

    it('fails on a malformed manifest', async () => {
      await writeFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, '{ nope');

      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`);

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain('malformed split manifest');
      expect(await readFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, 'utf8')).toEqual('{ nope');
    });

    it('fails when the blockers cannot be read', async () => {
      const failing = async (url, options) => (url.includes('/dependencies/')
        ? { ok: false, status: 500 }
        : fixture.world.fetchFn(url, options));
      const origin = {
        resolve: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum' }),
        resolveWithRef: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum', repoRef: 'darthjee/arcanum' })
      };
      const issueClientFactory = new IssueClientFactory({
        origin, githubToken: { get: async () => 'fake-token' }, fetchFn: failing
      });
      const outcome = await commandResult(() => new ArcanumSplitIssueSpecFlowLink(fixture.context, {
        issueClientFactory,
        labelApplier: new SpecTypeLabelApplier({ execFileAsync: fixture.world.execFileAsync })
      }).run(ISSUE_ID, ...[
        'generation', 'implementation_split', 'fold'
      ].map((type, index) => `${ISSUE_ID}_0${index + 1}_${type}.md:${101 + index}`)));

      expect(outcome.stdout).toContain('STATUS=failed\nERROR=Error: could not fetch blockers of #102');
      expect(await manifest()).not.toBeNull();
    });
  });

  it('never prints the token', async () => {
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();
    const outcome = await link(...pairs);

    expect(outcome.stdout).not.toContain('fake-token');
    expect(JSON.stringify(fixture.world.calls)).not.toContain('fake-token');
  });
});
