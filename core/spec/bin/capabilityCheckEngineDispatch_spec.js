import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'capability_check.sh');

const available = [
  'SKILL=plan-issue', 'HARNESS=claude-code',
  'NAME=user.choice', 'STATUS=available', 'CAPABILITY=tty.prompt',
  'NAME=context.restart', 'STATUS=available', 'CAPABILITY=context.handoff', ''
].join('\n');

// Routing spec for the native-only capability-check command (issue #1156),
// run end to end through the real arcanum/_lib/capability_check.sh shim.
// There is no shell twin, so there is no parity spec. The command reads the
// checked-in manifests, proofs and SKILL.md files of this checkout.
describe('capability-check native-only routing (via the real capability_check.sh shim)', () => {
  let repo;
  let homeDir;
  let env;

  const runShim = (args, extraEnv = {}) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, { ...env, ...extraEnv });
  const check = (extraEnv) => runShim([repo.repoPath, 'plan-issue', 'user.choice', 'context.restart'], extraEnv);

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    homeDir = await createTempDir('arcanum-core-capability-check-home-');
    env = { PATH: process.env.PATH, HOME: homeDir };
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir)]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('exits 0 when every name is available', async () => {
        expect(await check()).toEqual({ stdout: available, stderr: '', code: 0 });
      });

      it('forwards ARCANUM_HARNESS and exits 3 when blocked', async () => {
        const result = await check({ ARCANUM_HARNESS: 'pi' });

        expect(result.code).toEqual(3);
        expect(result.stderr).toEqual('');
        expect(result.stdout).toContain('HARNESS=pi\n');
        expect(result.stdout).toContain('NAME=user.choice\nSTATUS=blocked\nCAPABILITY=tty.prompt\nREASON=unsupported\n');
        expect(result.stdout).toContain('CAPABILITY=user.structured_choice\nREASON=unsupported\n');
        expect(result.stdout).toContain('NAME=context.restart\nSTATUS=blocked\n');
      });

      it('exits 1 on an unknown harness', async () => {
        const result = await check({ ARCANUM_HARNESS: 'other' });

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: invalid adapter manifest');
      });
    });
  });

  it('treats an empty ARCANUM_HARNESS as claude-code', async () => {
    expect(await check({ ARCANUM_HARNESS: '' })).toEqual({ stdout: available, stderr: '', code: 0 });
  });

  it('does not require the target to be a git repository', async () => {
    const result = await runShim([homeDir, 'init-claude', 'permission.allowlist']);

    expect(result.code).withContext(result.stderr).toEqual(0);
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
      expect(await check()).toEqual({
        stdout: available, stderr: notDockerReadyWarning('capability-check'), code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.'], ['.', 'plan-issue']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
