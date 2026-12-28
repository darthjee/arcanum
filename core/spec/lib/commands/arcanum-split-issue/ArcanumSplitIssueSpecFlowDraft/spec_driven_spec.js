import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SPEC_DRIVEN_HUB, SPEC_DRIVEN_UNITS, installSpecDrivenHub } from '../../../../support/factories/specDrivenHub.js';
import {
  HUB,
  OTHER_HUB,
  splitIssueSpecFlowDraftSetup
} from '../../../../support/factories/splitIssueSpecFlowDraftSetup.js';

describe('ArcanumSplitIssueSpecFlowDraft spec-driven mode', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, writeDraft } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  beforeEach(async () => {
    await manifest.setMode('spec_driven', SPEC_DRIVEN_HUB);
  });

  it('records the implementation type and stamps the pointer', async () => {
    const file = await writeDraft('999_01_a.md');

    expect(await call('type', file, 'implementation')).toEqual({ stdout: 'TYPE=implementation\n', code: 0 });
    expect((await manifest.read()).types).toEqual({ '999_01_a.md': 'implementation' });
    expect(await readFile(file, 'utf8')).toContain(`**Spec hub:** [${SPEC_DRIVEN_HUB}]`);
  });

  for (const type of ['generation', 'enhancement', 'implementation_split', 'fold']) {
    it(`refuses ${type} with the recursion-guard message`, async () => {
      const file = await writeDraft('999_01_a.md');
      const { stdout, code } = await call('type', file, type);

      expect(code).toEqual(2);
      expect(stdout).toEqual(
        'ERROR=a spec-driven split creates implementation issues only; a new spec cycle needs a new epic\n'
      );
      expect((await manifest.read()).types).toEqual({});
      expect(await readFile(file, 'utf8')).not.toContain('Spec hub');
    });
  }

  it('refuses suggest-hub and hub', async () => {
    expect((await call('suggest-hub', 'Title')).code).toEqual(2);
    expect((await call('hub', OTHER_HUB)).stdout).toContain('ERROR=the hub of a spec-driven split comes from');
    expect((await manifest.read()).hub).toEqual(SPEC_DRIVEN_HUB);
  });

  describe('edge', () => {
    beforeEach(async () => {
      for (const name of ['999_01_a.md', '999_02_b.md', '999_03_c.md']) {
        await call('type', await writeDraft(name), 'implementation');
      }
    });

    it('records a confirmed edge, once', async () => {
      expect(await call('edge', '999_02_b.md', '999_01_a.md')).toEqual({
        stdout: 'EDGE=999_02_b.md:999_01_a.md\n', code: 0
      });
      expect((await call('edge', 'docs/agents/issues/999_02_b.md', '999_01_a.md')).code).toEqual(0);
      expect((await manifest.read()).edges).toEqual([{ blocked: '999_02_b.md', blocker: '999_01_a.md' }]);
    });

    it('rejects a self-edge and a cycle', async () => {
      await call('edge', '999_02_b.md', '999_01_a.md');
      await call('edge', '999_03_c.md', '999_02_b.md');

      expect((await call('edge', '999_01_a.md', '999_01_a.md')).code).toEqual(2);
      expect((await call('edge', '999_01_a.md', '999_03_c.md')).code).toEqual(2);
      expect((await manifest.read()).edges.length).toEqual(2);
    });

    it('rejects a draft with no recorded type and a path outside the issues folder', async () => {
      await writeDraft('999_04_d.md');

      expect((await call('edge', '999_04_d.md', '999_01_a.md')).code).toEqual(2);
      expect((await call('edge', '../x.md', '999_01_a.md')).code).toEqual(2);
    });

    it('needs two arguments and a spec-driven split', async () => {
      expect((await call('edge', '999_02_b.md')).code).toEqual(1);
      await manifest.setMode('pointer_copy', HUB);
      expect((await call('edge', '999_02_b.md', '999_01_a.md')).code).toEqual(1);
    });
  });

  describe('check', () => {
    const [RESOLVER, GUARD, ORDERING] = SPEC_DRIVEN_UNITS;

    /**
     * Types two implementation drafts and covers every unit.
     * @returns {Promise<void>} resolves once recorded.
     */
    async function prepare() {
      await installSpecDrivenHub(fixture.repoPath);
      await manifest.setMode('spec_driven', SPEC_DRIVEN_HUB);

      for (const name of ['999_01_a.md', '999_02_b.md']) {
        await call('type', await writeDraft(name), 'implementation');
      }

      await manifest.setCoverage(RESOLVER, { title: 'Title of 999_01_a.md' });
      await manifest.setCoverage(GUARD, { title: 'Title of 999_02_b.md' });
      await manifest.setCoverage(ORDERING, { waived: 'covered elsewhere' });
    }

    it('passes a complete set', async () => {
      await prepare();
      await call('edge', '999_02_b.md', '999_01_a.md');

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('fails with no draft', async () => {
      await installSpecDrivenHub(fixture.repoPath);

      expect(await call('check')).toEqual({
        stdout: 'STATUS=invalid\nREASON=a spec-driven split needs at least one implementation draft\n',
        code: 2
      });
    });

    it('fails on a non-implementation type recorded in the manifest', async () => {
      await prepare();
      await writeDraft('999_03_c.md');
      await writeFile(manifest.file, JSON.stringify({
        ...(await manifest.read()),
        types: { '999_01_a.md': 'implementation', '999_02_b.md': 'implementation', '999_03_c.md': 'fold' }
      }));

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toEqual('STATUS=invalid\nREASON=expected implementation at position 3, got fold\n');
    });

    it('fails on a coverage title that matches no draft', async () => {
      await prepare();
      await manifest.setCoverage(RESOLVER, { title: 'Shared resolver' });

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toContain('STATUS=invalid\nREASON=');
      expect(stdout).toContain('\'Shared resolver\', which is no draft\'s title');
    });

    it('fails on a gap', async () => {
      await prepare();
      await manifest.clearCoverage(ORDERING);

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toContain(`neither covered nor waived: ${ORDERING}`);
    });

    it('fails on an edge naming a missing draft', async () => {
      await prepare();
      await writeFile(manifest.file, JSON.stringify({
        ...(await manifest.read()),
        edges: [{ blocked: '999_09_ghost.md', blocker: '999_01_a.md' }]
      }));

      expect((await call('check')).stdout).toEqual(
        'STATUS=invalid\nREASON=an edge names 999_09_ghost.md, but no such draft exists\n'
      );
    });

    it('fails when the hub cannot be read', async () => {
      await prepare();
      await rm(path.join(fixture.repoPath, SPEC_DRIVEN_HUB));

      expect((await call('check')).stdout).toContain('cannot be read');
    });

    it('is ok for a pointer_copy manifest', async () => {
      await manifest.setMode('pointer_copy', SPEC_DRIVEN_HUB);
      await writeDraft('999_01_a.md');

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });
  });
});
