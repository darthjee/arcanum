import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createTempDir, removeTempDir } from './tempDir.js';

const execFileAsync = promisify(execFile);

const IDENTITY = ['-c', 'user.name=Test', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false'];

/**
 * Build a throwaway git repo (one seed commit, no remote) for specs that
 * need real spec histories.
 * @returns {Promise<{rootPath: string, repoPath: string, git: Function,
 *   write: Function, commit: Function, cleanup: Function}>} the repo.
 */
export async function createSpecRepo() {
  const rootPath = await createTempDir('arcanum-core-spec-repo-');
  const repoPath = path.join(rootPath, 'repo');

  const git = async (...args) => {
    const { stdout } = await execFileAsync('git', [...IDENTITY, '-C', repoPath, ...args]);

    return stdout;
  };

  const write = async (file, content = `# ${file}\n\nContent of ${file}.\n`) => {
    await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
    await writeFile(path.join(repoPath, file), content);
  };

  const commit = async (message) => {
    await git('add', '--all');
    await git('commit', '--quiet', '-m', message);

    return (await git('rev-parse', 'HEAD')).trim();
  };

  await mkdir(repoPath, { recursive: true });
  await git('init', '--quiet', '-b', 'main');
  await write('README.md');
  await commit('seed');

  return { rootPath, repoPath, git, write, commit, cleanup: () => removeTempDir(rootPath) };
}
