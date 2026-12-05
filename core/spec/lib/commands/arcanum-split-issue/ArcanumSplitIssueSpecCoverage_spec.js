import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecCoverage from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js';
import SplitManifest from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import {
  SPEC_DRIVEN_HUB, SPEC_DRIVEN_POINTER, SPEC_DRIVEN_UNITS, installSpecDrivenHub
} from '../../../support/factories/specDrivenHub.js';
import { buildSpecDrivenWorld, commandResult } from '../../../support/factories/specDrivenWorld.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';

const ISSUE_ID = '999';
const [RESOLVER, GUARD, ORDERING] = SPEC_DRIVEN_UNITS;
const PARENT_DRAFT = `${ISSUE_ID}-parent.md`;

describe('ArcanumSplitIssueSpecCoverage', () => {
  const fixture = splitIssueCommandFixture();
  let world;
  let context;

  /**
   * @param {object} [liveBody] - the parent's live body, when a test needs one.
   * @returns {Promise<void>} resolves once the world and a spec-driven manifest exist.
   */
  async function setup(liveBody = '') {
    ({ world, context } = buildSpecDrivenWorld(fixture.repoPath, { issueData: { [ISSUE_ID]: { body: liveBody } } }));
    await installSpecDrivenHub(fixture.repoPath);
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('spec_driven', SPEC_DRIVEN_HUB);
  }

  beforeEach(async () => {
    await setup();
  });

  /**
   * @param {...string} args - the subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  function call(...args) {
    return commandResult(() => new ArcanumSplitIssueSpecCoverage(context, {
      githubIssueService: context._githubIssueService
    }).run(ISSUE_ID, ...args));
  }

  /**
   * @returns {Promise<object>} the recorded coverage.
   */
  async function coverage() {
    return (await new SplitManifest(fixture.repoPath, ISSUE_ID).read()).coverage;
  }

  /**
   * Maps every unit.
   * @returns {Promise<void>} resolves once covered.
   */
  async function coverAll() {
    await call('cover', RESOLVER, 'Shared resolver');
    await call('cover', GUARD, 'Pointer guard');
    await call('waive', ORDERING, 'covered elsewhere');
  }

  /**
   * @param {string} name - the file name.
   * @param {string} content - the content.
   * @returns {Promise<string>} the absolute path.
   */
  async function writeIssueFile(name, content) {
    const file = path.join(fixture.repoPath, 'docs/agents/issues', name);

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);

    return file;
  }

  describe('units', () => {
    it('prints the non-drop rows, then the drop rows', async () => {
      expect(await call('units')).toEqual({
        stdout: `UNIT=${RESOLVER}\nUNIT=${GUARD}\nUNIT=${ORDERING}\nDROP=hub: Goal\nDROP=\`acceptance.md\`\n`,
        code: 0
      });
    });

    it('exits 2 without a spec-driven manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).delete();

      const result = await call('units');

      expect(result.code).toEqual(2);
      expect(result.stdout).toContain('ERROR=');
    });

    it('exits 2 for a pointer-copy manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('pointer_copy', SPEC_DRIVEN_HUB);

      expect((await call('units')).code).toEqual(2);
    });
  });

  describe('cover, waive and uncover', () => {
    it('records a title and a waiver, and clears a mapping', async () => {
      expect(await call('cover', RESOLVER, ' Shared resolver ')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      expect(await call('waive', GUARD, 'build history')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      expect(await coverage()).toEqual({ [RESOLVER]: { title: 'Shared resolver' }, [GUARD]: { waived: 'build history' } });

      expect((await call('uncover', RESOLVER)).code).toEqual(0);
      expect(await coverage()).toEqual({ [GUARD]: { waived: 'build history' } });
    });

    it('replaces an earlier mapping of the same unit', async () => {
      await call('cover', RESOLVER, 'One');
      await call('waive', RESOLVER, 'later');

      expect(await coverage()).toEqual({ [RESOLVER]: { waived: 'later' } });
    });

    it('rejects an unknown unit, and a drop row', async () => {
      for (const unit of ['`nope.md`', 'hub: Goal']) {
        const result = await call('cover', unit, 'T');

        expect(result.code).toEqual(2);
        expect(result.stdout).toContain('ERROR=unknown unit');
      }

      expect((await call('uncover', '`nope.md`')).code).toEqual(2);
      expect(await coverage()).toEqual({});
    });

    it('rejects a blank waive reason and a blank title', async () => {
      expect((await call('waive', RESOLVER, '   ')).code).toEqual(2);
      expect((await call('cover', RESOLVER, '')).code).toEqual(2);
      expect(await coverage()).toEqual({});
    });

    it('rejects a title or reason with a pipe or newline', async () => {
      expect((await call('cover', RESOLVER, 'a | b')).code).toEqual(2);
      expect((await call('cover', RESOLVER, 'a\nb')).code).toEqual(2);
      expect((await call('waive', RESOLVER, 'a | b')).code).toEqual(2);
      expect(await coverage()).toEqual({});
    });

    it('rejects a wrong argument count', async () => {
      expect((await call('cover', RESOLVER)).code).toEqual(2);
      expect((await call('uncover', RESOLVER, 'x')).code).toEqual(2);
    });
  });

  describe('check', () => {
    it('reports every gap with exit 2', async () => {
      await call('cover', RESOLVER, 'Shared resolver');

      expect(await call('check')).toEqual({ stdout: `STATUS=gaps\nGAP=${GUARD}\nGAP=${ORDERING}\n`, code: 2 });
    });

    it('is ok once every unit is covered or waived', async () => {
      await coverAll();

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('lets one issue cover several units', async () => {
      await call('cover', RESOLVER, 'Same');
      await call('cover', GUARD, 'Same');
      await call('cover', ORDERING, 'Same');

      expect((await call('check')).code).toEqual(0);
    });
  });

  describe('table', () => {
    const TABLE = [
      '## Coverage',
      '| Fold-map row | Covered by |',
      '| --- | --- |',
      `| ${RESOLVER} | Shared resolver |`,
      `| ${GUARD} | Pointer guard |`,
      `| ${ORDERING} | waived: covered elsewhere |`
    ].join('\n');

    it('refuses while any unit is uncovered', async () => {
      await writeIssueFile(PARENT_DRAFT, '# Parent\n\nBody\n');

      expect((await call('table', PARENT_DRAFT)).code).toEqual(2);
    });

    it('appends the section to a fresh draft', async () => {
      await coverAll();
      const file = await writeIssueFile(PARENT_DRAFT, `# Parent\n\n${SPEC_DRIVEN_POINTER}\n\nBody\n`);

      expect(await call('table', PARENT_DRAFT)).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      expect(await readFile(file, 'utf8')).toEqual(`# Parent\n\n${SPEC_DRIVEN_POINTER}\n\nBody\n\n${TABLE}\n`);
    });

    it('replaces the section on a re-run with no duplicate', async () => {
      await coverAll();
      const file = await writeIssueFile(PARENT_DRAFT, '# Parent\n\nBody\n');

      await call('table', PARENT_DRAFT);
      await call('cover', RESOLVER, 'Renamed resolver');
      await call('table', `docs/agents/issues/${PARENT_DRAFT}`);

      const text = await readFile(file, 'utf8');

      expect(text.match(/## Coverage/g).length).toEqual(1);
      expect(text).toContain(`| ${RESOLVER} | Renamed resolver |`);
      expect(text).not.toContain('Shared resolver');
    });

    it('rejects a path outside the issues folder and a non-parent draft', async () => {
      await coverAll();

      expect((await call('table', '../x.md')).code).toEqual(2);
      expect((await call('table', `${ISSUE_ID}_01_sub.md`)).code).toEqual(2);
      expect((await call('table', `${ISSUE_ID}-missing.md`)).code).toEqual(2);
      expect((await call('table')).code).toEqual(2);
    });
  });

  describe('resolve', () => {
    const LIVE = [
      SPEC_DRIVEN_POINTER, '', 'Shared resolver is described here.', '',
      '## Coverage', '| Fold-map row | Covered by |', '| --- | --- |',
      `| ${RESOLVER} | Shared resolver |`, `| ${GUARD} | Pointer guard |`,
      `| ${ORDERING} | waived: covered elsewhere |`, '', '## After', '', '| x | Shared resolver |', ''
    ].join('\n');

    /**
     * @returns {Promise<void>} resolves once two sub-issue drafts exist.
     */
    async function writeDrafts() {
      await writeIssueFile(`${ISSUE_ID}_01_resolver.md`, '# Shared resolver\n\nBody\n');
      await writeIssueFile(`${ISSUE_ID}_02_guard.md`, '# Issue: Pointer guard\n\nBody\n');
    }

    beforeEach(async () => {
      await setup(LIVE);
      await writeDrafts();
    });

    it('replaces titles in the Coverage section only and keeps the pointer', async () => {
      const result = await call('resolve', `${ISSUE_ID}_01_resolver.md:101`, `docs/agents/issues/${ISSUE_ID}_02_guard.md:102`);

      expect(result).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      expect(world.updates.length).toEqual(1);

      const { body } = world.updates[0];

      expect(body).toContain(`| ${RESOLVER} | #101 |`);
      expect(body).toContain(`| ${GUARD} | #102 |`);
      expect(body).toContain(`| ${ORDERING} | waived: covered elsewhere |`);
      expect(body).toContain('Shared resolver is described here.');
      expect(body).toContain('| x | Shared resolver |');
      expect(body.split('\n')[0]).toEqual(SPEC_DRIVEN_POINTER);
    });

    it('is idempotent: a second run changes nothing', async () => {
      await call('resolve', `${ISSUE_ID}_01_resolver.md:101`);
      const result = await call('resolve', `${ISSUE_ID}_01_resolver.md:101`);

      expect(result.stdout).toEqual('STATUS=ok\n');
      expect(world.updates.length).toEqual(1);
    });

    it('does not need the manifest', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).delete();

      expect((await call('resolve', `${ISSUE_ID}_01_resolver.md:101`)).stdout).toEqual('STATUS=ok\n');
    });

    it('reports a failed update as STATUS=failed with exit 0', async () => {
      world.failUpdateFor.push(Number(ISSUE_ID));

      const result = await call('resolve', `${ISSUE_ID}_01_resolver.md:101`);

      expect(result.code).toEqual(0);
      expect(result.stdout).toMatch(/^STATUS=failed\nERROR=.+\n$/);
    });

    it('reports a body with no Coverage section', async () => {
      await setup('Just a body');
      await writeDrafts();

      expect(await call('resolve', `${ISSUE_ID}_01_resolver.md:101`)).toEqual({
        stdout: 'STATUS=failed\nERROR=no Coverage section\n', code: 0
      });
    });

    it('reports a malformed pair and a missing draft, still exit 0', async () => {
      expect((await call('resolve', 'nonsense')).stdout).toContain('STATUS=failed');
      expect((await call('resolve', `${ISSUE_ID}_09_gone.md:5`)).stdout).toContain('STATUS=failed');
    });
  });

  describe('usage', () => {
    it('rejects an unknown subcommand, extra arguments and a bad id', async () => {
      expect((await call('nope')).code).toEqual(2);
      expect((await call('units', 'x')).code).toEqual(2);
      expect((await call('check', 'x')).code).toEqual(2);
      expect((await commandResult(() => new ArcanumSplitIssueSpecCoverage(context).run('abc', 'units'))).code)
        .toEqual(2);
    });
  });
});
