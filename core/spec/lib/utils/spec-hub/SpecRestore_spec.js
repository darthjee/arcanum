import { lstat, readFile, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import SpecRestore from '../../../../lib/utils/spec-hub/SpecRestore.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const FILES = [`${TOPIC}/a.md`, HUB, `${TOPIC}/sub/b.md`];
const FLAT_HUB = 'docs/agents/specs/flat.md';

describe('SpecRestore', () => {
  let repo;
  let restorer;

  const read = (file) => readFile(path.join(repo.repoPath, file), 'utf8');

  /**
   * Commit the given files, then delete the targets in a second commit.
   * @param {string[]} files - the files to create.
   * @param {string} target - what to `git rm -r`.
   * @returns {Promise<string>} the deletion commit.
   */
  const addAndDelete = async (files, target) => {
    for (const file of files) {
      await repo.write(file);
    }
    await repo.commit('add');
    await repo.git('rm', '--quiet', '-r', target);

    return repo.commit('delete');
  };

  beforeEach(async () => {
    repo = await createSpecRepo();
    restorer = new SpecRestore({ repoPath: repo.repoPath });
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('#restore', () => {
    it('restores a deleted directory hub with all its parts', async () => {
      const commit = await addAndDelete([...FILES, 'docs/agents/specs/other.md'], TOPIC);

      expect(await restorer.restore({ hub: HUB, commit })).toEqual(FILES);
      for (const file of FILES) {
        expect(await read(file)).toEqual(`# ${file}\n\nContent of ${file}.\n`);
      }
    });

    it('restores a single-file hub from a short sha', async () => {
      const commit = await addAndDelete([FLAT_HUB, 'docs/agents/specs/other.md'], FLAT_HUB);

      expect(await restorer.restore({ hub: FLAT_HUB, commit: commit.slice(0, 8) })).toEqual([FLAT_HUB]);
      expect(await read(FLAT_HUB)).toContain('Content of');
    });

    it('writes only absent paths and never overwrites an existing file', async () => {
      const commit = await addAndDelete(FILES, TOPIC);
      await repo.write(HUB, 'edited locally\n');

      expect(await restorer.restore({ hub: HUB, commit }))
        .toEqual([`${TOPIC}/a.md`, `${TOPIC}/sub/b.md`]);
      expect(await read(HUB)).toEqual('edited locally\n');
    });

    it('narrows the restore to the given paths', async () => {
      const commit = await addAndDelete(FILES, TOPIC);

      expect(await restorer.restore({ hub: HUB, commit, paths: [`${TOPIC}/a.md`] }))
        .toEqual([`${TOPIC}/a.md`]);
      expect((await captureRejection(read(HUB))).code).toEqual('ENOENT');
    });

    it('returns [] when nothing is absent', async () => {
      const commit = await addAndDelete(FILES, TOPIC);
      await restorer.restore({ hub: HUB, commit });

      expect(await restorer.restore({ hub: HUB, commit })).toEqual([]);
    });

    it('stages and commits nothing', async () => {
      const commit = await addAndDelete(FILES, TOPIC);

      await restorer.restore({ hub: HUB, commit });

      expect(await repo.git('diff', '--cached', '--name-only')).toEqual('');
      expect((await repo.git('rev-parse', 'HEAD')).trim()).toEqual(commit);
    });

    it('does not restore a file that was a symlink', async () => {
      await repo.write(HUB);
      await symlink('specs.md', path.join(repo.repoPath, TOPIC, 'link.md'));
      await repo.commit('add');
      await repo.git('rm', '--quiet', '-r', TOPIC);
      const commit = await repo.commit('delete');

      expect(await restorer.restore({ hub: HUB, commit })).toEqual([HUB]);
      expect((await captureRejection(lstat(path.join(repo.repoPath, TOPIC, 'link.md')))).code)
        .toEqual('ENOENT');
    });

    it('refuses to write through a symlinked folder', async () => {
      const commit = await addAndDelete(FILES, TOPIC);
      await rm(path.join(repo.repoPath, 'docs'), { recursive: true, force: true });
      await repo.write('elsewhere/keep.txt');
      await symlink(path.join(repo.repoPath, 'elsewhere'), path.join(repo.repoPath, 'docs'));

      const error = await captureRejection(restorer.restore({ hub: HUB, commit }));

      expect(error.message).toContain('docs is not a directory');
    });

    [undefined, null, '', 'HEAD', 'abc', '--all', 'abcd^', 'abcd:x'].forEach((commit) => {
      it(`refuses the commit ${JSON.stringify(commit)}`, async () => {
        const error = await captureRejection(restorer.restore({ hub: HUB, commit }));

        expect(error.message).toContain('is not a commit sha');
      });
    });

    it('fails for an unknown sha', async () => {
      expect(await captureRejection(restorer.restore({ hub: HUB, commit: 'deadbeef' }))).toBeDefined();
    });

    it('refuses an invalid hub path', async () => {
      const error = await captureRejection(restorer.restore({ hub: '../x.md', commit: 'deadbeef' }));

      expect(error.message).toContain('Invalid spec hub path');
    });

    [
      [HUB, 'docs/agents/specs/other/a.md'],
      [HUB, `${TOPIC}/../other.md`],
      [FLAT_HUB, `${TOPIC}/a.md`]
    ].forEach(([hub, outside]) => {
      it(`refuses ${outside} for the spec ${hub}`, async () => {
        const error = await captureRejection(
          restorer.restore({ hub, commit: 'deadbeef', paths: [outside] })
        );

        expect(error.message).toContain('outside the spec root');
      });
    });
  });
});
