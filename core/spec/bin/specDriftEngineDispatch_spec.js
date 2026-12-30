import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_drift.sh');
const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PLAN_DIR = 'docs/agents/plans/1-topic';

// Routing spec for the native-only spec-drift command (issue #993), run end
// to end through the real arcanum/_lib/spec_drift.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `native`, it runs native on the host with the
// "not docker-ready" warning. The command needs no GitHub, so nothing is
// faked.
describe('spec-drift native-only routing (via the real spec_drift.sh shim)', () => {
  let repo;
  let homeDir;
  let env;

  /**
   * Write a file under the fixture repo.
   * @param {string} file - the repo-relative path.
   * @param {string} content - the content.
   */
  const write = async (file, content) => {
    await mkdir(path.dirname(path.join(repo.repoPath, file)), { recursive: true });
    await writeFile(path.join(repo.repoPath, file), content);
  };

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  /**
   * The expected check-mode output for the seeded plan, unstamped.
   * @param {string} revision - the current revision.
   * @returns {string} the stdout.
   */
  const unstamped = (revision) => [
    `PLAN_SPEC=${HUB}`, 'PLAN_REVISION=', `CURRENT_REVISION=${revision}`, 'DRIFT=unstamped', ''
  ].join('\n');

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    homeDir = await createTempDir('arcanum-core-spec-drift-home-');
    env = { PATH: process.env.PATH, HOME: homeDir };
    await write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
    await write(`${TOPIC}/a.md`, '# a\n');
    await write(`${PLAN_DIR}/plan.md`, `# Plan\n\nSpec: [My topic](${HUB})\n`);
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

      it('stamps a hub and then checks the plan against it', async () => {
        const stamp = await runShim(repo.repoPath, '--stamp', HUB);

        expect(stamp.code).toEqual(0);
        expect(stamp.stdout).toMatch(/^REVISION=sha256:[0-9a-f]{64}\nSPEC_LINE=.+\n$/);
        expect(stamp.stdout).toContain(`\nSPEC_LINE=Spec: [Spec](${HUB})\n`);

        const revision = stamp.stdout.split('\n')[0].replace('REVISION=', '');

        expect(await runShim(repo.repoPath, PLAN_DIR)).toEqual({
          stdout: unstamped(revision), stderr: '', code: 0
        });
      });

      it('exits 1 for a plan directory without plan.md', async () => {
        const result = await runShim(repo.repoPath, 'docs/agents/plans/nope');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: ');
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
      const result = await runShim(repo.repoPath, PLAN_DIR);

      expect(result.code).toEqual(0);
      expect(result.stdout).toContain('DRIFT=unstamped\n');
      expect(result.stderr).toEqual(notDockerReadyWarning('spec-drift'));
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
