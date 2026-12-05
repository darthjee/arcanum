import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_fold_check.sh');
const HUB = 'docs/agents/specs/my-topic/specs.md';
const FOOTER = `> Folded from spec \`${HUB}\` by #50.`;

// Routing spec for the native-only spec-fold-check command (issue #968), run
// end to end through the real arcanum/_lib/spec_fold_check.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec: this spec proves the shim reaches core/bin/arcanum in every
// engine.mode and that under engine.mode=docker, with its migration-status
// `native`, it runs native on the host with the "not docker-ready" warning.
// It exercises --verify (working tree only, no network) and the preflight's
// operational error (the hub is absent on the base ref, which is read before
// any GitHub call), so no GitHub traffic is needed.
describe('spec-fold-check native-only routing (via the real spec_fold_check.sh shim)', () => {
  let repo;
  let homeDir;
  let fakeGh;
  let env;

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  /**
   * Leave the working tree as a finished fold has it.
   * @returns {Promise<void>} resolves once written.
   */
  const finishFold = async () => {
    await mkdir(path.join(repo.repoPath, 'docs/agents'), { recursive: true });
    await writeFile(path.join(repo.repoPath, 'docs/agents/a.md'), `# A\n\n${FOOTER}\n`);
  };

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-spec-fold-check-home-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir), fakeGh.cleanup()]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('prints STATUS=pass for a finished fold with --verify', async () => {
        await finishFold();

        expect(await runShim(repo.repoPath, '--verify', HUB, '50'))
          .toEqual({ stdout: 'STATUS=pass\n', stderr: '', code: 0 });
      });

      it('prints STATUS=fail and the FAIL lines, exiting 1, for an unfinished fold', async () => {
        expect(await runShim(repo.repoPath, '--verify', HUB, '50')).toEqual({
          stdout: `STATUS=fail\nFAIL=footer: no footer for ${HUB} by #50\n`, stderr: '', code: 1
        });
      });

      it('exits 1 with an arcanum: message and no STATUS= when the hub is not on the base ref', async () => {
        const result = await runShim(repo.repoPath, HUB, '50');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain(`arcanum: could not read ${HUB} on origin/main`);
      });

      it('exits 1 with the usage for a bad hub path', async () => {
        const result = await runShim(repo.repoPath, 'README.md', '50');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('Usage: spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>');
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
      await finishFold();

      expect(await runShim(repo.repoPath, '--verify', HUB, '50')).toEqual({
        stdout: 'STATUS=pass\n', stderr: notDockerReadyWarning('spec-fold-check'), code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
