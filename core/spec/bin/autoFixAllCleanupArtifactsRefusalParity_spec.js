import path from 'node:path';
import { detachHead, expectDetachedHeadRefusal, snapshotRepoState } from '../support/utils/detachedHead.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { isolateGlobalConfig } from '../support/utils/isolatedGlobalConfig.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';
import { createCleanupArtifactsParity } from '../support/factories/autoFixAllCleanupArtifactsParity.js';

describe('auto-fix-all-cleanup-artifacts parity (shell vs. native) — refusal and invalid repository cases', () => {
  const {
    ID,
    ISSUE_FILE,
    MODEL_EMAIL,
    MODEL_NAME,
    NATIVE_BIN,
    PLAN_DIR,
    SHELL_SCRIPT,
    configureIdentity,
    runCommand,
    seedArtifacts
  } = createCleanupArtifactsParity(isolateGlobalConfig());

  describe('on a detached HEAD (refusal, issue #947)', () => {
    [
      { title: 'with nothing to clean up (issue file and plan dir untracked)', seed: false },
      { title: 'with the issue file and plan dir tracked', seed: true }
    ].forEach(({ title, seed }) => {
      it(`refuses identically on both sides, leaving the repo and the remote untouched (${title})`, async () => {
        const shellRepo = await createGitFixtureRepo();
        const nativeRepo = await createGitFixtureRepo();

        try {
          await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
          if (seed) {
            await Promise.all([seedArtifacts(shellRepo.repoPath), seedArtifacts(nativeRepo.repoPath)]);
          }
          await Promise.all([detachHead(shellRepo.repoPath), detachHead(nativeRepo.repoPath)]);
          const [shellBefore, nativeBefore] = await Promise.all([
            snapshotRepoState(shellRepo), snapshotRepoState(nativeRepo)
          ]);

          const shell = await runCommand(
            [SHELL_SCRIPT, shellRepo.repoPath, ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
          );
          const native = await runCommand(
            [
              process.execPath, NATIVE_BIN, 'auto-fix-all-cleanup-artifacts',
              nativeRepo.repoPath, ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL
            ],
            nativeRepo.repoPath
          );

          expectDetachedHeadRefusal({ shell, native });
          expect(await snapshotRepoState(shellRepo)).toEqual(shellBefore);
          expect(await snapshotRepoState(nativeRepo)).toEqual(nativeBefore);
        } finally {
          await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
        }
      });
    });
  });

  describe('a present-but-non-directory repo_path (hard failure)', () => {
    it('matches shell exit code and stderr message, with no stdout on either side', async () => {
      const cwd = await createTempDir('arcanum-core-afaca-parity-');

      try {
        const missingPath = path.join(cwd, 'no-such-dir');
        const args = [missingPath, ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL];
        const shell = await runCommand([SHELL_SCRIPT, ...args], cwd);
        const native = await runCommand(
          [process.execPath, NATIVE_BIN, 'auto-fix-all-cleanup-artifacts', ...args],
          cwd
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).not.toEqual(0);
        expect(shell.stdout).toEqual('');
        expect(shell.stderr.trim()).toEqual(`Error: not a directory: ${missingPath}`);
        expect(native.stderr.trim()).toContain(`Error: not a directory: ${missingPath}`);
      } finally {
        await removeTempDir(cwd);
      }
    });
  });

  describe('a non-git repo_path (hard failure)', () => {
    it('matches shell exit code and stderr message, with no stdout on either side', async () => {
      const cwd = await createTempDir('arcanum-core-afaca-parity-');

      try {
        const args = [cwd, ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL];
        const shell = await runCommand([SHELL_SCRIPT, ...args], cwd);
        const native = await runCommand(
          [process.execPath, NATIVE_BIN, 'auto-fix-all-cleanup-artifacts', ...args],
          cwd
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).not.toEqual(0);
        expect(shell.stdout).toEqual('');
        expect(shell.stderr.trim()).toEqual(`Error: not a git repository: ${cwd}`);
        expect(native.stderr.trim()).toContain(`Error: not a git repository: ${cwd}`);
      } finally {
        await removeTempDir(cwd);
      }
    });
  });
});
