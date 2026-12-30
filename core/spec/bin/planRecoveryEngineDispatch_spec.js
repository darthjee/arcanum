import { chmod, mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'plan_recovery.sh');
const DRIFT_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_drift.sh');
const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART = `${TOPIC}/a.md`;
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const PLAN_DIR = 'docs/agents/plans/997-topic';

// Routing spec for the native-only plan-recovery command (issue #997), run
// end to end through the real arcanum/_lib/plan_recovery.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there
// is no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, that the exit codes pass through, and that under
// engine.mode=docker, with its migration-status.json status `host-only`
// (the menu needs /dev/tty), it runs native on the host with no
// "not docker-ready" warning and never starts a container.
//
// The shim runs detached (a new session, so /dev/tty cannot be opened),
// which makes a stale plan take the no-TTY fallback (exit 4) rather than
// prompt. The native path's `env -i` keeps only PATH and HOME, so GitHub
// is faked through PATH alone: a fake `gh` for the token, and a `node`
// stand-in (core/bin/arcanum's shebang) that runs the real node with the
// fake-fetch preload, its scenario baked into the script.
describe('plan-recovery native-only routing (via the real plan_recovery.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `body` as the body of issue 997.
   * @param {string} body - the issue body (single quotes are not allowed).
   */
  const serveIssue = async (body) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-body FAKE_FETCH_ISSUE_ID=997',
      `export FAKE_FETCH_ISSUE_BODY='${body}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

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
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env, undefined, { detached: true });

  /**
   * The current revision of the seeded hub.
   * @returns {Promise<string>} the revision.
   */
  const currentRevision = async () => {
    const { stdout } = await runCommand([DRIFT_SCRIPT, repo.repoPath, '--stamp', HUB], repo.repoPath, env);

    return stdout.split('\n')[0].replace('REVISION=', '');
  };

  /**
   * Seed a plan stamped with the current revision of the seeded hub.
   */
  const stampPlan = async () => {
    await write(`${PLAN_DIR}/plan.md`, `# Plan\n\nSpec: [My topic](${HUB})\nSpec revision: \`${await currentRevision()}\`\n`);
  };

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-plan-recovery-home-');
    nodeDir = await createTempDir('arcanum-core-plan-recovery-node-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
    await write(PART, '# a\n');
    await serveIssue(POINTER);
    await stampPlan();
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

      it('prints STALE=false for a plan that is not stale, without prompting', async () => {
        expect(await runShim(repo.repoPath, '997', PLAN_DIR)).toEqual({
          stdout: 'STALE=false\n', stderr: '', code: 0
        });
      });

      it('exits 4 with the chat fallback for a stale plan without a TTY', async () => {
        await write(PART, '# a\n\nchanged\n');

        const result = await runShim(repo.repoPath, '997', PLAN_DIR);

        expect(result.code).toEqual(4);
        expect(result.stdout).toMatch(/^STALE=true\nKIND=revision\nFALLBACK=chat\nMESSAGE=spec changed since planning: /);
        expect(result.stdout).toContain('OPTION=replan\nOPTION=restamp\nOPTION=keep\nOPTION=chat\n');
      });

      it('re-stamps with --restamp', async () => {
        await write(PART, '# a\n\nchanged\n');

        const revision = await currentRevision();

        expect(await runShim(repo.repoPath, '997', PLAN_DIR, '--restamp')).toEqual({
          stdout: `STALE=true\nKIND=revision\nCHOICE=restamp\nRESTAMPED=${PLAN_DIR}/plan.md\nREVISION=${revision}\n`,
          stderr: '',
          code: 0
        });
      });

      it('empties the plan directory with --replan', async () => {
        await serveIssue('## Context');

        const result = await runShim(repo.repoPath, '997', PLAN_DIR, '--replan');

        expect(result).toEqual({
          stdout: `STALE=true\nKIND=hub\nCHOICE=replan\nREMOVED=${PLAN_DIR}\n`, stderr: '', code: 0
        });
        expect(await readdir(path.join(repo.repoPath, PLAN_DIR))).toEqual([]);
      });

      it('exits 2 with REJECTED= for --restamp on a plan that is not stale', async () => {
        const result = await runShim(repo.repoPath, '997', PLAN_DIR, '--restamp');

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('REJECTED=--restamp does not apply: the plan is not stale\n');
        expect(result.stderr).toContain('--restamp does not apply');
      });

      it('exits 1 when the issue cannot be fetched', async () => {
        const result = await runShim(repo.repoPath, '998', PLAN_DIR);

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toMatch(/could not fetch issue #998/);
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

    it('runs native on the host, with no warning and no container', async () => {
      expect(await runShim(repo.repoPath, '997', PLAN_DIR)).toEqual({
        stdout: 'STALE=false\n', stderr: '', code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.'], ['.', '997']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
