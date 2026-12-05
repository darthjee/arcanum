import { mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldFooter from '../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import SpecFoldVerify from '../../../../lib/utils/spec-hub/SpecFoldVerify.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const SINGLE = 'docs/agents/specs/small.md';
const INDEX = [
  '# Specs',
  '',
  '| Spec | Summary | Status |',
  '| --- | --- | --- |',
  '| [Other](specs/other.md) | Another spec. | Ready |',
  ''
];

describe('SpecFoldVerify', () => {
  let repoPath;
  let verify;

  /**
   * @param {string} file - the repo-relative path.
   * @param {...string} lines - its lines.
   * @returns {Promise<void>} resolves once written.
   */
  const write = async (file, ...lines) => {
    await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
    await writeFile(path.join(repoPath, file), `${lines.join('\n')}\n`);
  };

  /**
   * @param {string} hub - the hub path.
   * @returns {Promise<string[]>} the failures as `check: detail`.
   */
  const failures = async (hub = HUB) => (await verify.check(hub, '50')).map(({ check, detail }) => `${check}: ${detail}`);

  beforeEach(async () => {
    repoPath = await createTempDir('arcanum-core-fold-verify-');
    verify = new SpecFoldVerify({ repoPath });
    await write('docs/agents/specs.md', ...INDEX);
    await write('docs/agents/architecture/a.md', '# A', '', SpecFoldFooter.line(HUB, 50));
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  it('passes for a finished directory fold', async () => {
    expect(await failures()).toEqual([]);
  });

  it('passes for a finished single-file fold', async () => {
    await write('docs/agents/architecture/b.md', SpecFoldFooter.line(SINGLE, 50));

    expect(await failures(SINGLE)).toEqual([]);
  });

  it('passes when the index file is gone', async () => {
    await rm(path.join(repoPath, 'docs/agents/specs.md'));

    expect(await failures()).toEqual([]);
  });

  describe('spec-files', () => {
    it('reports a leftover directory', async () => {
      await write(HUB, '# Left');

      expect(await failures()).toEqual([`spec-files: ${TOPIC}`]);
    });

    it('reports a leftover single-file hub', async () => {
      await write(SINGLE, '# Left');
      await write('docs/agents/architecture/b.md', SpecFoldFooter.line(SINGLE, 50));

      expect(await failures(SINGLE)).toEqual([`spec-files: ${SINGLE}`]);
    });

    it('reports a leftover symlink', async () => {
      await mkdir(path.join(repoPath, 'docs/agents/specs'), { recursive: true });
      await symlink('elsewhere', path.join(repoPath, TOPIC));

      expect(await failures()).toEqual([`spec-files: ${TOPIC}`]);
    });
  });

  describe('index-row', () => {
    it('reports a row naming the topic directory', async () => {
      await write('docs/agents/specs.md', ...INDEX, '| [My topic](specs/my-topic/specs.md) | Left. | Ready |');

      expect(await failures()).toEqual(['index-row: | [My topic](specs/my-topic/specs.md) | Left. | Ready |']);
    });

    it('reports a row carrying the full hub path', async () => {
      await write('docs/agents/specs.md', ...INDEX, `| \`${HUB}\` | Left. | Ready |`);

      expect(await failures()).toEqual([`index-row: | \`${HUB}\` | Left. | Ready |`]);
    });

    it('reports a single-file hub row', async () => {
      await write('docs/agents/specs.md', ...INDEX, '| [Small](specs/small.md) | Left. | Ready |');
      await write('docs/agents/architecture/b.md', SpecFoldFooter.line(SINGLE, 50));

      expect(await failures(SINGLE)).toEqual(['index-row: | [Small](specs/small.md) | Left. | Ready |']);
    });

    it('ignores prose and fenced text, and rows of other topics', async () => {
      await write('docs/agents/specs.md', ...INDEX, 'See specs/my-topic/specs.md.', '```', '| specs/my-topic/specs.md |', '```');

      expect(await failures()).toEqual([]);
    });
  });

  describe('footer', () => {
    it('reports a missing footer', async () => {
      await write('docs/agents/architecture/a.md', '# A');

      expect(await failures()).toEqual([`footer: no footer for ${HUB} by #50`]);
    });

    it('does not count a footer with a different fold issue', async () => {
      await write('docs/agents/architecture/a.md', SpecFoldFooter.line(HUB, 12), SpecFoldFooter.line(HUB, 13));

      expect(await failures()).toEqual([`footer: no footer for ${HUB} by #50; found only #12, #13`]);
    });
  });

  it('reports every failure in check order', async () => {
    await write(HUB, '# Left');
    await write('docs/agents/specs.md', ...INDEX, '| [My topic](specs/my-topic/specs.md) | Left. | Ready |');
    await write('docs/agents/architecture/a.md', '# A');

    expect((await failures()).map((line) => line.split(':')[0])).toEqual(['spec-files', 'index-row', 'footer']);
  });
});
