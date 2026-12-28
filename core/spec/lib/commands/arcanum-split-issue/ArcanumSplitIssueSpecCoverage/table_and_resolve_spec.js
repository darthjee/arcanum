import { readFile } from 'node:fs/promises';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { SPEC_DRIVEN_POINTER } from '../../../../support/factories/specDrivenHub.js';
import {
  GUARD,
  ISSUE_ID,
  ORDERING,
  PARENT_DRAFT,
  RESOLVER,
  splitIssueSpecCoverageSetup
} from '../../../../support/factories/splitIssueSpecCoverageSetup.js';

describe('ArcanumSplitIssueSpecCoverage table', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { call, coverAll, writeIssueFile } = fixture;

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

describe('ArcanumSplitIssueSpecCoverage resolve', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { setup, call, writeIssueFile } = fixture;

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
    expect(fixture.world.updates.length).toEqual(1);

    const { body } = fixture.world.updates[0];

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
    expect(fixture.world.updates.length).toEqual(1);
  });

  it('does not need the manifest', async () => {
    await new SplitManifest(fixture.repoPath, ISSUE_ID).delete();

    expect((await call('resolve', `${ISSUE_ID}_01_resolver.md:101`)).stdout).toEqual('STATUS=ok\n');
  });

  it('reports a failed update as STATUS=failed with exit 0', async () => {
    fixture.world.failUpdateFor.push(Number(ISSUE_ID));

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
