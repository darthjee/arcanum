import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecRevision from '../../../../lib/utils/spec-hub/SpecRevision.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('SpecRevision', () => {
  let repoPath;

  /**
   * Write a file under the temp repo.
   * @param {string} file - the repo-relative path.
   * @param {string} content - the content.
   */
  const write = async (file, content) => {
    await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
    await writeFile(path.join(repoPath, file), content);
  };

  beforeEach(async () => {
    repoPath = await createTempDir('arcanum-core-spec-revision-');
    await write('specs/specs.md', '# Hub\n');
    await write('specs/a.md', 'alpha\n');
    await write('specs/b.md', 'beta\n');
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  describe('.compute', () => {
    const files = ['specs/specs.md', 'specs/a.md', 'specs/b.md'];

    it('matches the revision pattern', async () => {
      expect(await SpecRevision.compute(repoPath, files)).toMatch(SpecRevision.PATTERN);
    });

    it('is deterministic', async () => {
      expect(await SpecRevision.compute(repoPath, files)).toBe(await SpecRevision.compute(repoPath, files));
    });

    it('changes when one byte of content changes', async () => {
      const before = await SpecRevision.compute(repoPath, files);

      await write('specs/a.md', 'alphA\n');

      expect(await SpecRevision.compute(repoPath, files)).not.toBe(before);
    });

    it('changes when two parts swap order', async () => {
      const swapped = ['specs/specs.md', 'specs/b.md', 'specs/a.md'];

      expect(await SpecRevision.compute(repoPath, swapped)).not.toBe(await SpecRevision.compute(repoPath, files));
    });

    it('changes when a part is renamed with identical content', async () => {
      const before = await SpecRevision.compute(repoPath, files);

      await rename(path.join(repoPath, 'specs/b.md'), path.join(repoPath, 'specs/c.md'));

      expect(await SpecRevision.compute(repoPath, ['specs/specs.md', 'specs/a.md', 'specs/c.md'])).not.toBe(before);
    });
  });
});
