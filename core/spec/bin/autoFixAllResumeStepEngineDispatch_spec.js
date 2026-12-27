import { chmod, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'auto-fix-all', 'scripts', 'resume_step.sh');

// Routing spec for the native-only auto-fix-all-resume-step command (issue
// #1032), run end to end through the real
// auto-fix-all/scripts/resume_step.sh shim. GitHub is faked like in
// blockingQuestionsEngineDispatch_spec.js: a fake `gh` and a `node`
// stand-in that preloads the fake fetch, since the native path's `env -i`
// keeps only PATH and HOME.
describe('auto-fix-all-resume-step native-only routing (via the real resume_step.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  const serveIssue = async ({ labels = 'Refined', prOpen = false } = {}) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-phase FAKE_FETCH_ISSUE_ID=1032',
      `export FAKE_FETCH_ISSUE_LABELS='${labels}'`,
      `export FAKE_FETCH_PR_OPEN='${prOpen ? 1 : 0}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-resume-step-home-');
    nodeDir = await createTempDir('arcanum-core-resume-step-node-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await serveIssue();
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir), removeTempDir(nodeDir), fakeGh.cleanup()]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('prints the step of the issue\'s stage label', async () => {
        expect(await runShim(repo.repoPath, '1032')).toEqual({ stdout: 'START=plan\n', stderr: '', code: 0 });
      });

      it('prints START=monitor for an open pull request', async () => {
        await serveIssue({ prOpen: true });

        expect(await runShim(repo.repoPath, '1032')).toEqual({ stdout: 'START=monitor\n', stderr: '', code: 0 });
      });

      it('falls back to enhance with a warning when the issue cannot be fetched', async () => {
        const result = await runShim(repo.repoPath, '998');

        expect(result.code).toBe(0);
        expect(result.stdout).toBe('START=enhance\n');
        expect(result.stderr).toContain('could not fetch issue #998');
      });
    });
  });

  describe('with engine.mode docker', () => {
    let fakeDocker;

    beforeEach(async () => {
      fakeDocker = await createFakeDockerBin({ mode: 'passthrough' });
      env = { ...env, PATH: `${fakeDocker.binDir}${path.delimiter}${env.PATH}` };
      await seedEngineMode(repo, 'docker');
    });

    afterEach(async () => {
      await fakeDocker.cleanup();
    });

    it('runs native on the host with the not-docker-ready warning', async () => {
      const result = await runShim(repo.repoPath, '1032');

      expect(result.code).toBe(0);
      expect(result.stdout).toBe('START=plan\n');
      expect(result.stderr).toBe(notDockerReadyWarning('auto-fix-all-resume-step'));
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
