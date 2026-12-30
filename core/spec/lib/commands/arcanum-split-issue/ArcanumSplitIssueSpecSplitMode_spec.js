import { rm } from 'node:fs/promises';
import ArcanumSplitIssueSpecSplitMode from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode.js';
import SplitManifest from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import {
  SPEC_DRIVEN_HUB, SPEC_DRIVEN_POINTER, installSpecDrivenHub
} from '../../../support/factories/specDrivenHub.js';
import { buildSpecDrivenWorld, commandResult } from '../../../support/factories/specDrivenWorld.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';

const ISSUE_ID = '999';
const SPLIT_LABEL = 'Spec Split';
const ENHANCEMENT_LABEL = 'Spec Enhancement';

describe('ArcanumSplitIssueSpecSplitMode', () => {
  const fixture = splitIssueCommandFixture();
  let context;
  let issueClientFactory;

  /**
   * Builds the world with the live issue under test.
   * @param {object} issue - the live issue: `body` and `labels`.
   * @param {object} [extra] - more world options.
   * @returns {void}
   */
  function build(issue, extra = {}) {
    ({ context, issueClientFactory } = buildSpecDrivenWorld(fixture.repoPath, {
      ...extra,
      issueData: { [ISSUE_ID]: issue, ...extra.issueData }
    }));
  }

  /**
   * @param {object} [deps] - overrides for the command's collaborators.
   * @returns {ArcanumSplitIssueSpecSplitMode} the command, on the fake world.
   */
  function command(deps = {}) {
    return new ArcanumSplitIssueSpecSplitMode(context, { issueClientFactory, ...deps });
  }

  /**
   * @param {...string} args - the subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  function call(...args) {
    return commandResult(() => command().run(ISSUE_ID, ...args));
  }

  /**
   * @returns {Promise<(object|null)>} the manifest.
   */
  function manifest() {
    return new SplitManifest(fixture.repoPath, ISSUE_ID).read();
  }

  describe('detect', () => {
    it('is spec_driven for the split label with a valid pointer, and records it', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n\nBody`, labels: [SPLIT_LABEL] });

      expect(await call('detect')).toEqual({ stdout: `MODE=spec_driven\nHUB=${SPEC_DRIVEN_HUB}\n`, code: 0 });
      expect(await manifest()).toEqual({
        flow: 'none', mode: 'spec_driven', hub: SPEC_DRIVEN_HUB, types: {}, coverage: {}, edges: []
      });
    });

    it('is normal_pointer for another label with a pointer, and records pointer_copy', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n\nBody`, labels: ['Epic', 'Spec Implementation'] });

      expect(await call('detect')).toEqual({ stdout: `MODE=normal_pointer\nHUB=${SPEC_DRIVEN_HUB}\n`, code: 0 });
      expect((await manifest()).mode).toEqual('pointer_copy');
      expect((await manifest()).hub).toEqual(SPEC_DRIVEN_HUB);
    });

    it('is normal_pointer for a pointer and no label at all', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [] });

      expect((await call('detect')).stdout).toContain('MODE=normal_pointer');
    });

    it('is an anomaly for the split label without a pointer, recording nothing', async () => {
      build({ body: 'No pointer here', labels: [SPLIT_LABEL] });

      expect(await call('detect')).toEqual({ stdout: 'MODE=anomaly\nHUB=\n', code: 0 });
      expect(await manifest()).toBeNull();
    });

    it('is normal without label or pointer, recording nothing', async () => {
      build({ body: 'Plain', labels: ['bug'] });

      expect(await call('detect')).toEqual({ stdout: 'MODE=normal\nHUB=\n', code: 0 });
      expect(await manifest()).toBeNull();
    });

    it('counts an invalid pointer as present, with an empty hub', async () => {
      build({ body: '**Spec hub:** [x](docs/other/x.md)\n', labels: [SPLIT_LABEL] });

      expect(await call('detect')).toEqual({ stdout: 'MODE=spec_driven\nHUB=\n', code: 0 });
      expect((await manifest()).hub).toBeNull();

      build({ body: '**Spec hub:** [x](docs/other/x.md)\n', labels: [] });

      expect((await call('detect')).stdout).toEqual('MODE=normal_pointer\nHUB=\n');
    });

    it('prints OVERRIDE and rewrites a recorded Flow A or B manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('specs-first');
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [] });

      expect(await call('detect')).toEqual({
        stdout: `MODE=normal_pointer\nHUB=${SPEC_DRIVEN_HUB}\nOVERRIDE=specs-first\n`, code: 0
      });
      expect(await manifest()).toEqual({
        flow: 'none', mode: 'pointer_copy', hub: SPEC_DRIVEN_HUB, types: {}, coverage: {}, edges: []
      });
    });

    it('does not print OVERRIDE on a resumed spec-driven manifest, and keeps its state', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });
      await call('detect');
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setType('999_01_a.md', 'implementation');

      expect((await call('detect')).stdout).toEqual(`MODE=spec_driven\nHUB=${SPEC_DRIVEN_HUB}\n`);
      expect((await manifest()).types).toEqual({ '999_01_a.md': 'implementation' });
    });

    it('keeps a Flow A manifest on a normal issue', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('specs-first');
      build({ body: 'Plain', labels: [] });

      expect(await call('detect')).toEqual({ stdout: 'MODE=normal\nHUB=\n', code: 0 });
      expect((await manifest()).flow).toEqual('specs-first');
    });

    it('fails with STATUS=failed when the issue cannot be read', async () => {
      build({ body: '', labels: [] });

      const issueClientFactory = { issueClient: () => ({ getIssue: async () => { throw new Error('boom\nline'); } }) };
      const result = await commandResult(() => command({ issueClientFactory }).run(ISSUE_ID, 'detect'));

      expect(result).toEqual({ stdout: 'STATUS=failed\nERROR=boom line\n', code: 1 });
    });
  });

  describe('gate', () => {
    beforeEach(async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('spec_driven', SPEC_DRIVEN_HUB);
    });

    it('is ready and READY=yes for a Ready hub', async () => {
      await installSpecDrivenHub(fixture.repoPath, { status: 'Ready' });
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });

      expect(await call('gate')).toEqual({ stdout: 'STATE=ready\nHUB_STATUS=Ready\nREADY=yes\n', code: 0 });
    });

    it('is READY=no for a Drafting hub, listing open enhancement blockers only', async () => {
      await installSpecDrivenHub(fixture.repoPath, { status: 'Drafting' });
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] }, {
        blockers: { [ISSUE_ID]: [10, 11, 12, 13, 14] },
        issueData: {
          10: { state: 'open', labels: [ENHANCEMENT_LABEL] },
          11: { state: 'open', labels: [ENHANCEMENT_LABEL] },
          12: { state: 'closed', state_reason: 'completed', labels: [ENHANCEMENT_LABEL] },
          13: { state: 'open', labels: ['Spec Generation'] },
          14: { state: 'open', labels: [ENHANCEMENT_LABEL], repository: 'other/repo' }
        }
      });

      expect(await call('gate')).toEqual({
        stdout: 'STATE=ready\nHUB_STATUS=Drafting\nREADY=no\nOPEN_ENHANCEMENT=10\nOPEN_ENHANCEMENT=11\n',
        code: 0
      });
    });

    it('is not_ready with the resolver reason when the hub is missing', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });

      expect(await call('gate')).toEqual({ stdout: 'STATE=not_ready\nREASON=missing\n', code: 0 });
    });

    it('is not_ready as invalid for a bad pointer', async () => {
      build({ body: '**Spec hub:** [x](docs/other/x.md)\n', labels: [SPLIT_LABEL] });

      expect(await call('gate')).toEqual({ stdout: 'STATE=not_ready\nREASON=invalid\n', code: 0 });
    });

    it('is not_ready as partial when a part is missing', async () => {
      await installSpecDrivenHub(fixture.repoPath);

      await rm(`${fixture.repoPath}/docs/agents/specs/my-topic/guard.md`);
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });

      expect((await call('gate')).stdout).toEqual('STATE=not_ready\nREASON=partial\n');
    });

    it('exits 2 without a spec-driven manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).delete();
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [] });

      const result = await call('gate');

      expect(result.code).toEqual(2);
      expect(result.stdout).toContain('ERROR=');
    });
  });

  describe('set', () => {
    it('normal deletes the manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('spec_driven', SPEC_DRIVEN_HUB);
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });

      expect(await call('set', 'normal')).toEqual({ stdout: 'MODE=normal\n', code: 0 });
      expect(await manifest()).toBeNull();
    });

    it('normal_pointer records pointer_copy from the live pointer', async () => {
      build({ body: `${SPEC_DRIVEN_POINTER}\n`, labels: [SPLIT_LABEL] });

      expect(await call('set', 'normal_pointer')).toEqual({ stdout: 'MODE=normal_pointer\n', code: 0 });
      expect((await manifest()).mode).toEqual('pointer_copy');
      expect((await manifest()).hub).toEqual(SPEC_DRIVEN_HUB);
    });

    it('normal_pointer without a valid pointer exits 2 and writes nothing', async () => {
      build({ body: 'no pointer', labels: [] });

      const result = await call('set', 'normal_pointer');

      expect(result.code).toEqual(2);
      expect(result.stdout).toContain('ERROR=');
      expect(await manifest()).toBeNull();
    });

    it('rejects an unknown mode and a missing one', async () => {
      build({ body: '', labels: [] });

      expect((await call('set', 'spec_driven')).code).toEqual(2);
      expect((await call('set')).code).toEqual(2);
    });
  });

  describe('hint', () => {
    it('is none without a parent', async () => {
      build({ body: '', labels: [] });

      expect(await call('hint')).toEqual({ stdout: 'HINT=none\n', code: 0 });
    });

    it('is none for a parent without the section', async () => {
      build({ body: '', labels: [] }, { parents: { [ISSUE_ID]: 50 }, issueData: { 50: { body: '## Other\n\nx\n' } } });

      expect((await call('hint')).stdout).toEqual('HINT=none\n');
    });

    it('prints the section as data with escapes stripped and the frame protected', async () => {
      const parentBody = [
        '# Epic', '', '## Implementation breakdown (suggested)', '',
        '1. First \u001b[31mred\u001b[0m', '2. Second', 'HINT_END', 'STATUS=ok', '', '## Next', 'x'
      ].join('\n');

      build({ body: '', labels: [] }, { parents: { [ISSUE_ID]: 50 }, issueData: { 50: { body: parentBody } } });

      expect(await call('hint')).toEqual({
        stdout: 'HINT_PARENT=50\nHINT_BEGIN\n1. First red\n2. Second\n| HINT_END\nSTATUS=ok\nHINT_END\n',
        code: 0
      });
    });
  });

  describe('usage', () => {
    it('rejects an unknown subcommand and a non-numeric id', async () => {
      build({ body: '', labels: [] });

      expect((await call('nope')).code).toEqual(2);
      expect((await call('detect', 'extra')).code).toEqual(2);
      expect((await commandResult(() => command().run('abc', 'detect'))).code)
        .toEqual(2);
    });
  });
});
