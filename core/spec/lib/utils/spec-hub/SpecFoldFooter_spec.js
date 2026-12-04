import { mkdir, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldFooter from '../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';

describe('SpecFoldFooter', () => {
  let repoPath;

  /**
   * Write a file under the temp repo.
   * @param {string} file - the repo-relative path.
   * @param {...string} lines - the file's lines.
   */
  const write = async (file, ...lines) => {
    await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
    await writeFile(path.join(repoPath, file), `${lines.join('\n')}\n`);
  };

  beforeEach(async () => {
    repoPath = await createTempDir('arcanum-core-fold-footer-');
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  describe('.line', () => {
    it('builds the exact footer line', () => {
      expect(SpecFoldFooter.line(HUB, 946))
        .toEqual('> Folded from spec `docs/agents/specs/my-topic/specs.md` by #946.');
    });
  });

  describe('.find', () => {
    it('reports a footer with its file and fold issue', async () => {
      await write('docs/agents/architecture/a.md', '# A', '', SpecFoldFooter.line(HUB, 946));

      expect(await SpecFoldFooter.find(repoPath, HUB))
        .toEqual([{ file: 'docs/agents/architecture/a.md', issue: 946 }]);
    });

    it('accepts a CRLF line ending', async () => {
      await write('docs/agents/a.md', `${SpecFoldFooter.line(HUB, 1)}\r`, '');

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([{ file: 'docs/agents/a.md', issue: 1 }]);
    });

    it('matches the exact hub path in the exact footer form only', async () => {
      await write(
        'docs/agents/a.md',
        SpecFoldFooter.line('docs/agents/specs/my-topic.md', 1),
        SpecFoldFooter.line('docs/agents/specs/my-topic-two/specs.md', 2),
        SpecFoldFooter.line(`${HUB}.bak`, 3),
        `Text ${SpecFoldFooter.line(HUB, 4)}`,
        `${SpecFoldFooter.line(HUB, 5)} and more.`,
        `> Folded from spec \`${HUB}\` by #x.`,
        `> Folded from spec \`${HUB}\` by #6`
      );

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });

    it('ignores files that are not Markdown or are outside docs/agents', async () => {
      await write('docs/agents/a.txt', SpecFoldFooter.line(HUB, 1));
      await write('docs/b.md', SpecFoldFooter.line(HUB, 2));

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });

    it('reports every match, sorted by file and then line, across different fold issues', async () => {
      await write('docs/agents/z.md', SpecFoldFooter.line(HUB, 946));
      await write('docs/agents/b/c.md', SpecFoldFooter.line(HUB, 900), '', SpecFoldFooter.line(HUB, 100));

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([
        { file: 'docs/agents/b/c.md', issue: 900 },
        { file: 'docs/agents/b/c.md', issue: 100 },
        { file: 'docs/agents/z.md', issue: 946 }
      ]);
    });

    it('skips symlinked docs and symlinked directories', async () => {
      await write('outside/doc.md', SpecFoldFooter.line(HUB, 1));
      await mkdir(path.join(repoPath, 'docs/agents'), { recursive: true });
      await symlink(path.join(repoPath, 'outside/doc.md'), path.join(repoPath, 'docs/agents/link.md'));
      await symlink(path.join(repoPath, 'outside'), path.join(repoPath, 'docs/agents/linked'));

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });

    it('does not follow a symlinked docs/agents', async () => {
      await write('outside/doc.md', SpecFoldFooter.line(HUB, 1));
      await mkdir(path.join(repoPath, 'docs'));
      await symlink(path.join(repoPath, 'outside'), path.join(repoPath, 'docs/agents'));

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });

    it('returns [] when there is no docs/agents', async () => {
      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });

    it('returns [] when docs is a file', async () => {
      await write('docs', 'not a directory');

      expect(await SpecFoldFooter.find(repoPath, HUB)).toEqual([]);
    });
  });
});
