import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createGitFixtureRepo } from '../../support/utils/gitFixtureRepo.js';
import {
  expectInvalidRepoPathParity, expectParity, git, NATIVE_BIN, runCommand, SHELL_SCRIPT
} from '../../support/utils/runCommand.js';

const execFileAsync = promisify(execFile);

const DIRTY_TREE_MESSAGE =
  'Error: working tree has uncommitted changes to tracked files — refusing to switch to the safe branch (would risk losing your work). Commit or discard your changes first.';

/**
 * @param {string[]} args - the `git` arguments.
 * @param {string} cwd - the repo to run them in.
 * @returns {Promise<string>} the command's trimmed stdout.
 */
async function gitOutput(args, cwd) {
  return (await execFileAsync('git', args, { cwd })).stdout.trim();
}

/**
 * Creates `issue-9` with one commit, pushes it and stays on it.
 * @param {string} repoPath - the fixture repo.
 * @returns {Promise<string>} the branch's abbreviated sha.
 */
async function seedIssueBranch(repoPath) {
  await git(['checkout', '--quiet', '-b', 'issue-9'], repoPath);
  await writeFile(path.join(repoPath, 'change.txt'), 'x');
  await git(['add', 'change.txt'], repoPath);
  await git(['commit', '--quiet', '-m', 'change'], repoPath);
  await git(['push', '--quiet', 'origin', 'issue-9'], repoPath);

  return gitOutput(['rev-parse', '--short', 'issue-9'], repoPath);
}

/**
 * @param {{repoPath: string}} shellRepo - the shell side's fixture repo.
 * @param {{repoPath: string}} nativeRepo - the native side's fixture repo.
 * @returns {Promise<{shell: object, native: object}>} both sides' results
 *   of `cleanup-branch <repo_path> 9`.
 */
async function runCleanup(shellRepo, nativeRepo) {
  const shell = await runCommand([SHELL_SCRIPT, 'cleanup-branch', shellRepo.repoPath, '9'], shellRepo.repoPath);
  const native = await runCommand(
    [process.execPath, NATIVE_BIN, 'auto-fix-all-github-cleanup-branch', nativeRepo.repoPath, '9'],
    nativeRepo.repoPath
  );

  return { shell, native };
}

/**
 * Asserts the repo was released: detached at `origin/main`, with
 * `issue-9` gone both locally and on the remote.
 * @param {{repoPath: string, remotePath: string}} repo - the fixture repo.
 * @returns {Promise<void>} resolves once asserted.
 */
async function expectReleased({ repoPath, remotePath }) {
  expect(await gitOutput(['branch', '--show-current'], repoPath)).toEqual('');
  expect(await gitOutput(['rev-parse', 'HEAD'], repoPath))
    .toEqual(await gitOutput(['rev-parse', 'origin/main'], repoPath));
  expect(await gitOutput(['branch', '--list', 'issue-9'], repoPath)).toEqual('');
  expect(await gitOutput(['branch', '--list', 'issue-9'], remotePath)).toEqual('');
}

// Parity test for the "auto-fix-all-github cleanup-branch" migrated
// entrypoint (issue #265) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/1007-cleanup-branch-should-not-discard-uncommitted-tracked-changes-with-reset-hard/plan.md's
// "Shared contracts".
// Unlike every sibling file in this directory, `cleanup-branch` never
// resolves `origin` via `Origin.js`/`origin.sh` (it only fetches/pushes
// against it), so its fixture repos keep their real local bare-repo
// remote instead of a github.com-shaped one, and it doesn't need a fake
// `gh`/`fetch` — hence no `setupParityTest`.
describe('auto-fix-all-github parity (shell vs. native) — cleanup-branch', () => {
  let shellRepo;
  let nativeRepo;

  beforeEach(async () => {
    [shellRepo, nativeRepo] = await Promise.all([createGitFixtureRepo(), createGitFixtureRepo()]);
  });

  afterEach(async () => {
    await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
  });

  // `git branch -D`'s stdout embeds a commit sha, which may differ
  // between the two independent fixture repos (different commit
  // timestamps), so each side is asserted against a prediction built
  // from its own repo's sha rather than against the other side.
  it('releases to origin/main and deletes the issue branch on both sides', async () => {
    const shellSha = await seedIssueBranch(shellRepo.repoPath);
    const nativeSha = await seedIssueBranch(nativeRepo.repoPath);

    const { shell, native } = await runCleanup(shellRepo, nativeRepo);

    expect(native.code).toEqual(shell.code);
    expect(shell.code).toEqual(0);
    expect(shell.stdout).toEqual(`BRANCH=origin/main\nDeleted branch issue-9 (was ${shellSha}).\n`);
    expect(native.stdout).toEqual(`BRANCH=origin/main\nDeleted branch issue-9 (was ${nativeSha}).\n`);

    await expectReleased(shellRepo);
    await expectReleased(nativeRepo);
  });

  it('matches shell when the local issue branch does not exist', async () => {
    for (const { repoPath } of [shellRepo, nativeRepo]) {
      await seedIssueBranch(repoPath);
      await git(['checkout', '--quiet', 'main'], repoPath);
      await git(['branch', '--quiet', '-D', 'issue-9'], repoPath);
    }

    const { shell, native } = await runCleanup(shellRepo, nativeRepo);

    expectParity(shell, native);
    expect(shell.code).toEqual(0);
    expect(shell.stdout).toEqual('BRANCH=origin/main\n');

    await expectReleased(shellRepo);
    await expectReleased(nativeRepo);
  });

  [
    { label: 'unstaged', stage: false },
    { label: 'staged', stage: true }
  ].forEach(({ label, stage }) => {
    it(`refuses on ${label} tracked changes, deleting and discarding nothing`, async () => {
      for (const { repoPath } of [shellRepo, nativeRepo]) {
        await seedIssueBranch(repoPath);
        await writeFile(path.join(repoPath, 'change.txt'), 'uncommitted');
        if (stage) await git(['add', 'change.txt'], repoPath);
      }

      const { shell, native } = await runCleanup(shellRepo, nativeRepo);

      expectParity(shell, native);
      expect(shell.code).toEqual(1);
      expect(shell.stdout).toEqual('');
      expect(shell.stderr).toEqual(`${DIRTY_TREE_MESSAGE}\n`);
      // core/bin/arcanum prefixes every failure with `arcanum: `.
      expect(native.stderr).toEqual(`arcanum: ${DIRTY_TREE_MESSAGE}\n`);

      for (const { repoPath, remotePath } of [shellRepo, nativeRepo]) {
        expect(await readFile(path.join(repoPath, 'change.txt'), 'utf8')).toEqual('uncommitted');
        expect(await gitOutput(['branch', '--show-current'], repoPath)).toEqual('issue-9');
        expect(await gitOutput(['branch', '--list', 'issue-9'], remotePath)).toEqual('issue-9');
      }
    });
  });

  it('matches shell for a non-directory / non-git repo_path (repo_path_enter parity)', async () => {
    await expectInvalidRepoPathParity('cleanup-branch', 'auto-fix-all-github-cleanup-branch', ['9']);
  });
});
