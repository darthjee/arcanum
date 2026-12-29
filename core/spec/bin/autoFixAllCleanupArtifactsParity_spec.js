import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { isolateGlobalConfig } from '../support/utils/isolatedGlobalConfig.js';
import { createCleanupArtifactsParity } from '../support/factories/autoFixAllCleanupArtifactsParity.js';

describe('auto-fix-all-cleanup-artifacts parity (shell vs. native) — cleanup cases', () => {
  const {
    ARCHITECT_EMAIL,
    ID,
    ISSUE_FILE,
    MODEL_EMAIL,
    MODEL_LINE,
    MODEL_NAME,
    NATIVE_BIN,
    PLAN_DIR,
    SHELL_SCRIPT,
    configureIdentity,
    git,
    normalizeCommitHash,
    runCommand,
    seedArtifacts,
    seedRepoConfig
  } = createCleanupArtifactsParity(isolateGlobalConfig());

  describe('nothing staged (issue file and plan dir untracked)', () => {
    it('matches shell exit code and stdout — both no-op silently', async () => {
      const repo = await createGitFixtureRepo();

      try {
        await configureIdentity(repo.repoPath);

        const args = [repo.repoPath, ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL];

        const shell = await runCommand([SHELL_SCRIPT, ...args], repo.repoPath);
        const native = await runCommand(
          [process.execPath, NATIVE_BIN, 'auto-fix-all-cleanup-artifacts', ...args],
          repo.repoPath
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toEqual('');
      } finally {
        await repo.cleanup();
      }
    });
  });

  describe('something staged (issue file and plan dir tracked)', () => {
    [
      {
        title: 'with no config',
        gitConfig: undefined,
        trailers: [MODEL_LINE, `Co-Authored-By: architect agent <${MODEL_EMAIL}>`]
      },
      {
        title: 'with omit_model_coauthor=false and an architect email',
        gitConfig: { omit_model_coauthor: false, agents: { architect: ARCHITECT_EMAIL } },
        trailers: [MODEL_LINE, `Co-Authored-By: architect agent <${ARCHITECT_EMAIL}>`]
      },
      {
        title: 'with omit_model_coauthor=true and an architect email',
        gitConfig: { omit_model_coauthor: true, agents: { architect: ARCHITECT_EMAIL } },
        trailers: [`Co-Authored-By: architect agent <${ARCHITECT_EMAIL}>`]
      },
      {
        title: 'with omit_model_coauthor=true and no architect email',
        gitConfig: { omit_model_coauthor: true },
        trailers: []
      }
    ].forEach(({ title, gitConfig, trailers }) => {
      it(`matches shell exit code and stdout, and produces the same commit message (${title})`, async () => {
        // Each side needs its own isolated repo — running both against a
        // shared repo would mean the second invocation sees the first
        // one's already-committed, already-pushed state instead of an
        // equivalent starting point.
        const shellRepo = await createGitFixtureRepo();
        const nativeRepo = await createGitFixtureRepo();

        try {
          await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
          await Promise.all([seedArtifacts(shellRepo.repoPath), seedArtifacts(nativeRepo.repoPath)]);
          await Promise.all([
            seedRepoConfig(shellRepo.repoPath, gitConfig),
            seedRepoConfig(nativeRepo.repoPath, gitConfig)
          ]);

          const args = [ISSUE_FILE, PLAN_DIR, ID, MODEL_NAME, MODEL_EMAIL];

          const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath, ...args], shellRepo.repoPath);
          const native = await runCommand(
            [process.execPath, NATIVE_BIN, 'auto-fix-all-cleanup-artifacts', nativeRepo.repoPath, ...args],
            nativeRepo.repoPath
          );

          // Neither side redirects `git commit`'s own stdout (only the
          // `git rm` calls are silenced), so both leak that summary block
          // to stdout, byte-identical modulo the necessarily-distinct
          // commit hash each side's separate fixture repo produces.
          expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
          expect(native.code).toEqual(shell.code);
          expect(shell.code).toEqual(0);
          expect(shell.stdout).toContain(`chore(docs): remove planning artifacts (issue #${ID})`);

          const [shellLog, nativeLog] = await Promise.all([
            git(['log', '-1', '--format=%B'], shellRepo.repoPath),
            git(['log', '-1', '--format=%B'], nativeRepo.repoPath)
          ]);
          const expected = [`chore(docs): remove planning artifacts (issue #${ID})`];

          if (trailers.length > 0) {
            expected.push('', ...trailers);
          }

          expect(nativeLog.stdout).toEqual(shellLog.stdout);
          expect(shellLog.stdout).toEqual(`${expected.join('\n')}\n\n`);
        } finally {
          await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
        }
      });
    });
  });

});
