import { execFile } from 'node:child_process';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import SpecGitEvidence from '../../../../lib/utils/spec-hub/SpecGitEvidence.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const execFileAsync = promisify(execFile);

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART = `${TOPIC}/a.md`;

const NONE = { history: 'none', commit: null, renamed_to: null };
const UNKNOWN = { history: 'unknown', commit: null, renamed_to: null };

/**
 * The evidence of a deletion.
 * @param {string} commit - the deleting commit.
 * @param {(string|null)} [renamedTo] - the new hub path.
 * @returns {object} the expected evidence.
 */
const deleted = (commit, renamedTo = null) => ({ history: 'deleted', commit, renamed_to: renamedTo });

describe('SpecGitEvidence', () => {
  let repo;
  let evidence;

  /**
   * Commit a directory-layout spec with one part.
   */
  const addSpec = async () => {
    await repo.write(HUB);
    await repo.write(PART);
    await repo.commit('add spec');
  };

  beforeEach(async () => {
    repo = await createSpecRepo();
    evidence = new SpecGitEvidence({ repoPath: repo.repoPath });
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('#for', () => {
    it('is none for a path that never existed', async () => {
      expect(await evidence.for(HUB, { isHub: true })).toEqual(NONE);
    });

    it('is deleted, with the commit, after a git rm', async () => {
      await addSpec();
      await repo.git('rm', '--quiet', '-r', TOPIC);
      const sha = await repo.commit('remove');

      expect(await evidence.for(HUB, { isHub: true })).toEqual(deleted(sha));
    });

    it('lets the newest event decide', async () => {
      await addSpec();
      await repo.git('rm', '--quiet', HUB);
      await repo.commit('remove');
      await repo.write(HUB);
      await repo.commit('add again');
      await repo.git('rm', '--quiet', HUB);
      const sha = await repo.commit('remove again');

      expect(await evidence.for(HUB, { isHub: true })).toEqual(deleted(sha));
    });

    it('reports renamed_to after a git mv of the hub', async () => {
      await addSpec();
      await repo.git('mv', HUB, 'docs/agents/specs/other.md');
      const sha = await repo.commit('rename');

      expect(await evidence.for(HUB, { isHub: true }))
        .toEqual(deleted(sha, 'docs/agents/specs/other.md'));
    });

    it('reports renamed_to after a git mv of the topic directory', async () => {
      await addSpec();
      await repo.git('mv', TOPIC, 'docs/agents/specs/new-topic');
      const sha = await repo.commit('rename');

      expect(await evidence.for(HUB, { isHub: true }))
        .toEqual(deleted(sha, 'docs/agents/specs/new-topic/specs.md'));
    });

    it('treats a rename to a non-hub shape as a deletion', async () => {
      await addSpec();
      await repo.git('mv', HUB, `${TOPIC}/overview.md`);
      const sha = await repo.commit('rename');

      expect(await evidence.for(HUB, { isHub: true })).toEqual(deleted(sha));
    });

    it('treats a renamed part as a deletion', async () => {
      await addSpec();
      await repo.git('mv', PART, `${TOPIC}/b.md`);
      const sha = await repo.commit('rename');

      expect(await evidence.for(PART)).toEqual(deleted(sha));
    });

    it('reads paths relative to a repo path below the git top level', async () => {
      await repo.write(`nested/${HUB}`);
      await repo.commit('add');
      await repo.git('rm', '--quiet', `nested/${HUB}`);
      const sha = await repo.commit('remove');
      await repo.write('nested/keep.txt');
      const nested = new SpecGitEvidence({ repoPath: path.join(repo.repoPath, 'nested') });

      expect(await nested.for(HUB, { isHub: true })).toEqual(deleted(sha));
    });

    it('is unknown for an uncommitted deletion', async () => {
      await addSpec();
      await rm(path.join(repo.repoPath, HUB));

      expect(await evidence.for(HUB, { isHub: true })).toEqual(UNKNOWN);
    });

    it('is unknown in a shallow clone', async () => {
      await addSpec();
      await repo.git('rm', '--quiet', HUB);
      await repo.commit('remove');
      const clone = path.join(repo.rootPath, 'shallow');
      await execFileAsync('git', ['clone', '--quiet', '--depth', '1', pathToFileURL(repo.repoPath).href, clone]);

      expect(await new SpecGitEvidence({ repoPath: clone }).for(HUB, { isHub: true })).toEqual(UNKNOWN);
    });

    it('is unknown outside a git work tree', async () => {
      const dir = await createTempDir('arcanum-core-no-git-');

      try {
        expect(await new SpecGitEvidence({ repoPath: dir }).for(HUB)).toEqual(UNKNOWN);
      } finally {
        await removeTempDir(dir);
      }
    });

    it('is unknown when git is not installed', async () => {
      const missing = new SpecGitEvidence({
        repoPath: repo.repoPath,
        execFileAsync: () => Promise.reject(Object.assign(new Error('spawn git ENOENT'), { code: 'ENOENT' }))
      });

      expect(await missing.for(HUB)).toEqual(UNKNOWN);
    });

    it('is unknown when the history walk fails', async () => {
      const failing = new SpecGitEvidence({
        repoPath: repo.repoPath,
        execFileAsync: (command, args, options) => (args.includes('log')
          ? Promise.reject(new Error('boom'))
          : execFileAsync(command, args, options))
      });

      expect(await failing.for(HUB)).toEqual(UNKNOWN);
    });

    it('walks the history once for lookups sharing a cache', async () => {
      const spy = jasmine.createSpy('execFileAsync').and.callFake(execFileAsync);
      const spied = new SpecGitEvidence({ repoPath: repo.repoPath, execFileAsync: spy });
      const cache = new Map();

      await spied.for(HUB, { cache });
      await spied.for(PART, { cache });

      expect(spy.calls.allArgs().filter(([, args]) => args.includes('log')).length).toEqual(1);
    });
  });
});
